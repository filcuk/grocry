// Plays the storyboard in scenes.mjs on two synced phones and saves the recording as
// docs/demo.avif. Uses the real server with temporary data; development data is not touched.
//
// Usage: pnpm demo [--no-build]
import { execFileSync, execSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { prepare, scenes } from './scenes.mjs';

const HOST = '127.0.0.1';
const SIZE = { width: 1000, height: 980 };
const FPS = 30;
/** AV1 quality: lower is better and larger. */
const CRF = 34;
const TIMEOUT = 10_000;
/** Time between the end of one tap and the start of the next. */
const TAP_GAP = 480;
/** Time to read a new caption before anything happens. */
const CAPTION_GAP = 450;
/** Seconds to fade from the end back to the first frame, so the loop has no jump. */
const LOOP_FADE = 0.9;

const root = join(import.meta.dirname, '..', '..');
const outFile = join(root, 'docs', 'demo.avif');

function checkTools() {
  let encoders = '';
  try {
    encoders = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    // Reported below.
  }
  if (!encoders.includes('libsvtav1')) {
    throw new Error('ffmpeg with libsvtav1 is needed on the PATH. See https://ffmpeg.org/download');
  }
  if (!existsSync(chromium.executablePath())) {
    throw new Error('Chromium is missing. Run: pnpm exec playwright install chromium');
  }
}

async function freePort() {
  const server = createServer().listen(0, HOST);
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
}

async function startServer(dataDir) {
  const port = await freePort();
  const child = spawn(process.execPath, [join(root, 'apps/server/dist/main.js')], {
    env: {
      ...process.env,
      HOST,
      PORT: String(port),
      DATA_DIR: dataDir,
      STATIC_DIR: join(root, 'apps/web/build'),
      LOG_LEVEL: 'error',
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  };
  const deadline = Date.now() + TIMEOUT;
  while (Date.now() < deadline && child.exitCode === null) {
    const ok = await fetch(`http://${HOST}:${port}/healthz`).then(
      (res) => res.ok,
      () => false,
    );
    if (ok) return { port, stop };
    await sleep(100);
  }
  await stop();
  throw new Error('The server did not start');
}

/** Forwards a second port to the server. Closing it cuts off only the phone that uses it. */
async function startProxy(target) {
  const sockets = new Set();
  const server = createServer((client) => {
    const upstream = connect(target, HOST);
    for (const [from, to] of [
      [client, upstream],
      [upstream, client],
    ]) {
      sockets.add(from);
      from.on('error', () => {});
      from.on('close', () => {
        sockets.delete(from);
        to.destroy();
      });
      from.pipe(to);
    }
  });
  const open = async (port) => {
    server.listen(port, HOST);
    await once(server, 'listening');
  };
  const close = async () => {
    if (!server.listening) return;
    const closed = once(server, 'close');
    server.close();
    for (const socket of sockets) socket.destroy();
    await closed;
  };
  await open(0);
  const { port } = server.address();
  return { port, close, reopen: () => open(port) };
}

/**
 * Turns on the dark theme in a stylesheet. The app follows the system theme, which a browser
 * can only emulate for the whole page, not for one of the phones.
 */
async function forceDark(route) {
  const response = await route.fetch();
  const css = (await response.text())
    .replace(/\(\s*prefers-color-scheme:\s*dark\s*\)/g, 'all')
    .replace(/color-scheme:\s*light dark/g, 'color-scheme:dark');
  await route.fulfill({ response, body: css });
}

/** What the storyboard can do with a phone. */
function createPhone(page, name, origin, proxy) {
  const frame = page.frame({ name });
  const find = (role, label) => frame.getByRole(role, { name: label, exact: true });
  const see = (role, label) => find(role, label).waitFor({ timeout: TIMEOUT });

  /** Centre of an element on the stage, once it is still and nothing covers it. */
  async function locate(role, label) {
    const element = find(role, label);
    await element.waitFor({ timeout: TIMEOUT });
    const deadline = Date.now() + TIMEOUT;
    let last;
    while (Date.now() < deadline) {
      const point = await element.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const hit = document.elementFromPoint(x, y);
        // Out of view, or behind the header or bottom bar (but not a running transition).
        const covered = !hit || hit.closest('header, .bar');
        if (covered && !el.contains(hit))
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return { x, y, clear: el.contains(hit) };
      });
      if (point.clear && last?.x === point.x && last?.y === point.y) {
        return page.evaluate(
          ([id, x, y]) => {
            const iframe = document.getElementById(id);
            const box = iframe.getBoundingClientRect();
            const scale = box.width / iframe.offsetWidth;
            return { x: box.x + x * scale, y: box.y + y * scale };
          },
          [name, point.x, point.y],
        );
      }
      last = point;
      await sleep(50);
    }
    throw new Error(`Phone ${name}: ${role} ${label} can't be tapped`);
  }

  return {
    see,
    background: () =>
      frame.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
    gone: (role, label) => find(role, label).waitFor({ state: 'detached', timeout: TIMEOUT }),
    async open(path) {
      await frame.goto(origin + path);
      await frame.getByRole('status').getByText('Synced').waitFor({ timeout: TIMEOUT });
    },
    async tap(role, label) {
      const { x, y } = await locate(role, label);
      await page.evaluate(
        ([left, top]) => {
          const tap = document.getElementById('tap');
          tap.style.left = `${left}px`;
          tap.style.top = `${top}px`;
          tap.animate(
            [
              { opacity: 0, transform: 'scale(1.5)' },
              { opacity: 1, transform: 'scale(1)', offset: 0.35 },
              { opacity: 1, transform: 'scale(0.9)', offset: 0.6 },
              { opacity: 0, transform: 'scale(1.3)' },
            ],
            { duration: 420 },
          );
        },
        [x, y],
      );
      await sleep(180);
      await page.mouse.click(x, y);
      await sleep(TAP_GAP);
    },
    /** Type into the field that was tapped last. */
    type: (text) => page.keyboard.type(text, { delay: 55 }),
    async goOffline() {
      await proxy.close();
      await frame.getByRole('status').getByText('Offline').waitFor({ timeout: TIMEOUT });
    },
    async goOnline() {
      await proxy.reopen();
      // What the browser does when the network returns.
      await frame.evaluate(() => window.dispatchEvent(new Event('online')));
      await frame.getByRole('status').getByText('Synced').waitFor({ timeout: TIMEOUT });
    },
  };
}

/** Saves every repaint as a PNG. `stop` returns the frames with their times in seconds. */
async function startCapture(page, dir) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  const writes = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    // Rejects only if the page is already closing.
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const file = `${String(frames.length).padStart(5, '0')}.png`;
    frames.push({ file, time: metadata.timestamp });
    writes.push(writeFile(join(dir, file), Buffer.from(data, 'base64')));
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  return async () => {
    const end = Date.now() / 1000;
    await cdp.send('Page.stopScreencast');
    await Promise.all(writes);
    return { frames, end };
  };
}

function encode({ frames, end }, dir, output) {
  // Repaints are irregular: give each frame its real duration, then resample.
  const list = frames.map(({ file, time }, i) => {
    const duration = Math.max(0.001, (frames[i + 1]?.time ?? end) - time);
    return `file '${file}'\nduration ${duration.toFixed(6)}`;
  });
  // The concat demuxer ignores the last duration unless another entry follows.
  list.push(`file '${frames.at(-1).file}'`);
  const length = end - frames[0].time;
  const listFile = join(dir, 'frames.txt');
  writeFileSync(listFile, list.join('\n'));
  execFileSync(
    'ffmpeg',
    [
      ...['-hide_banner', '-loglevel', 'error', '-y'],
      ...['-f', 'concat', '-i', listFile],
      ...['-loop', '1', '-framerate', String(FPS), '-t', String(LOOP_FADE)],
      ...['-i', join(dir, frames[0].file)],
      '-filter_complex',
      [
        // The repeated last entry would otherwise be held twice.
        `[0:v]fps=${FPS},trim=duration=${length.toFixed(3)},settb=AVTB,format=gbrp[demo]`,
        `[1:v]fps=${FPS},settb=AVTB,format=gbrp[start]`,
        `[demo][start]xfade=duration=${LOOP_FADE}:offset=${(length - LOOP_FADE).toFixed(3)}[loop]`,
        '[loop]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      ].join(';'),
      ...['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1'],
      ...['-c:v', 'libsvtav1', '-preset', '4', '-crf', String(CRF), '-g', '300'],
      ...['-loop', '0', '-f', 'avif', output],
    ],
    { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, SVT_LOG: '1' } },
  );
}

async function record(dir, cleanups) {
  const server = await startServer(join(dir, 'data'));
  cleanups.push(server.stop);
  const proxy = await startProxy(server.port);
  cleanups.push(proxy.close);
  const browser = await chromium.launch();
  cleanups.push(() => browser.close());

  // No service worker, so its banners stay out of the recording.
  const page = await browser.newPage({ viewport: SIZE, serviceWorkers: 'block', locale: 'en-GB' });
  // Another port is another origin, so each phone has its own database.
  const origins = { a: `http://${HOST}:${server.port}`, b: `http://${HOST}:${proxy.port}` };
  const stageUrl = `${origins.a}/__stage`;
  await page.route(stageUrl, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: readFileSync(join(import.meta.dirname, 'stage.html'), 'utf8'),
    }),
  );
  await page.route(`${origins.b}/**/*.css`, forceDark);
  await page.goto(stageUrl);
  const a = createPhone(page, 'a', origins.a, proxy);
  const b = createPhone(page, 'b', origins.b, proxy);
  // Only the right phone can lose its connection.
  delete a.goOffline;
  delete a.goOnline;
  const stage = { a, b, pause: sleep };

  await Promise.all([a.open('/'), b.open('/')]);
  const [light, dark] = await Promise.all([a.background(), b.background()]);
  if (light === dark) throw new Error('The right phone is not dark; check forceDark()');
  await prepare(stage);

  const setCaption = (text) =>
    page.evaluate(async (next) => {
      const caption = document.getElementById('caption');
      caption.style.opacity = '0';
      if (caption.textContent) await new Promise((resolve) => setTimeout(resolve, 150));
      caption.textContent = next;
      caption.style.opacity = '1';
    }, text);

  const framesDir = join(dir, 'frames');
  mkdirSync(framesDir);
  await setCaption(scenes[0].caption);
  await sleep(300);
  const stopCapture = await startCapture(page, framesDir);
  for (const { caption, run } of scenes) {
    console.log(`  ${caption}`);
    try {
      if (caption !== scenes[0].caption) {
        await setCaption(caption);
        await sleep(CAPTION_GAP);
      }
      await run(stage);
    } catch (err) {
      throw new Error(`Scene "${caption}" failed: ${err.message}`, { cause: err });
    }
  }
  return { capture: await stopCapture(), framesDir };
}

async function main() {
  checkTools();
  if (!process.argv.includes('--no-build')) {
    execSync('pnpm build', { cwd: root, stdio: 'inherit' });
  }

  const dir = mkdtempSync(join(tmpdir(), 'grocry-demo-'));
  const cleanups = [];
  const partial = `${outFile}.partial`;
  try {
    console.log('Recording');
    const { capture, framesDir } = await record(dir, cleanups);
    console.log(`Encoding ${capture.frames.length} frames`);
    mkdirSync(join(outFile, '..'), { recursive: true });
    encode(capture, framesDir, partial);
    renameSync(partial, outFile);
    const seconds = (capture.end - capture.frames[0].time).toFixed(1);
    const size = (statSync(outFile).size / 1024).toFixed(0);
    console.log(`Saved ${relative(root, outFile)} (${seconds} s, ${size} KB)`);
  } finally {
    for (const cleanup of cleanups.reverse()) {
      await cleanup().catch((err) => console.warn(`Cleanup failed: ${err.message}`));
    }
    rmSync(partial, { force: true });
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
