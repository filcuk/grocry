// Builds the newest release tag (vX.Y.Z) as a Docker image and saves it to
// deployments/, tagged with the version and `latest`.
//
// The build context is the tag's own source (`git archive`), not the working
// tree, so the archive always matches the release.
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

const NAME = 'grocry';
/** Same name as on GitHub's container registry, so a published image can replace an export. */
const IMAGE = `ghcr.io/filcuk/${NAME}`;
const root = join(import.meta.dirname, '..');
const outDir = join(root, 'deployments');

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

/** Start a command; `done` rejects unless it exits with 0. */
function run(command, args, stdio) {
  const child = spawn(command, args, { cwd: root, stdio });
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} ${args[0]} failed (exit ${code})`)),
    );
  });
  return { child, done };
}

async function main() {
  const version = git('tag', '--list', 'v*', '--sort=-v:refname')
    .split('\n')
    .find((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
  if (!version) {
    throw new Error('No release tag found. Create one first, e.g. `git tag v0.1.0`.');
  }

  const commit = git('rev-parse', `${version}^{commit}`);
  console.log(`Exporting ${version} (${commit.slice(0, 7)})`);
  const newer = Number(git('rev-list', '--count', `${version}..HEAD`));
  if (newer > 0) console.warn(`Note: ${newer} newer commit(s) are not in ${version}.`);

  // Fixed line endings, so a Windows checkout builds the same image.
  const source = run(
    'git',
    ['-c', 'core.autocrlf=false', '-c', 'core.eol=lf', 'archive', '--format=tar', commit],
    ['ignore', 'pipe', 'inherit'],
  );
  const build = run(
    'docker',
    [
      'build',
      ...['--tag', `${IMAGE}:${version}`, '--tag', `${IMAGE}:latest`],
      ...['--label', `org.opencontainers.image.version=${version}`],
      ...['--label', `org.opencontainers.image.revision=${commit}`],
      '-',
    ],
    ['pipe', 'inherit', 'inherit'],
  );
  await Promise.all([pipeline(source.child.stdout, build.child.stdin), source.done, build.done]);

  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `${NAME}-${version}.tar.gz`);
  const partial = `${file}.partial`;
  try {
    const save = run(
      'docker',
      ['save', `${IMAGE}:${version}`, `${IMAGE}:latest`],
      ['ignore', 'pipe', 'inherit'],
    );
    await Promise.all([
      pipeline(save.child.stdout, createGzip(), createWriteStream(partial)),
      save.done,
    ]);
    renameSync(partial, file);
  } finally {
    rmSync(partial, { force: true });
  }

  const size = (statSync(file).size / 1024 / 1024).toFixed(0);
  console.log(`\nSaved ${relative(root, file)} (${size} MB)`);
  console.log(`Load it on the server with: docker load -i ${NAME}-${version}.tar.gz`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
