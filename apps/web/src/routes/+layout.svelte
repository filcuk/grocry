<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { onNavigate, preloadCode } from '$app/navigation';
  import { asset, resolve } from '$app/paths';
  import type { RouteId } from '$app/types';
  import { getGrocry } from '#lib/data/index.ts';
  import { shareId } from '#lib/share.ts';
  import { slideScreens, stageMove } from '#lib/stage.ts';
  import connectingIcon from '#lib/ui/status-icons/1F504.svg?inline';
  import offlineIcon from '#lib/ui/status-icons/1F50C.svg?inline';
  import onlineIcon from '#lib/ui/status-icons/E254.svg?inline';
  import InstallBanner from '#lib/ui/InstallBanner.svelte';
  import ShareNotice from '#lib/ui/ShareNotice.svelte';
  import UpdateBanner from '#lib/ui/UpdateBanner.svelte';
  import { KeepScreenOn } from '#lib/wakeLock.svelte.ts';

  let { children } = $props();

  const { status, share } = getGrocry();
  const gone = share?.gone;
  const keepScreenOn = new KeepScreenOn();

  // Screens load on demand. Fetch them all now, so they open without a network even
  // before the service worker has taken over (or without one, as in development).
  onMount(() => {
    for (const file of Object.keys(import.meta.glob('./**/+page.svelte'))) {
      const route = (file.slice(1).replace('/+page.svelte', '') || '/') as RouteId;
      preloadCode(route).catch((err: unknown) => console.warn('Failed to preload', route, err));
    }
  });

  // Slide to where the next screen or catalogue level is, unless the browser animates the back gesture itself.
  onNavigate((navigation) => {
    const move = stageMove(navigation.from?.route.id, navigation.to?.route.id);
    if (!move || prefersReducedMotion.current) return;
    if (navigation.type === 'popstate' && navigation.event.hasUAVisualTransition) return;
    return slideScreens(move);
  });

  // Inlined in the bundle: the offline icon can't be fetched once it is needed.
  const connection = $derived(
    {
      online: { label: 'Synced', icon: onlineIcon },
      connecting: { label: 'Connecting…', icon: connectingIcon },
      offline: { label: 'Offline', icon: offlineIcon },
    }[$status],
  );
</script>

<header>
  <a class="brand" href={resolve('/')}>
    <img src={asset('icons/logo.svg')} alt="" width="32" height="32" />
    <span class="name">Grocry</span>
  </a>
  <span class={['status', $status]} role="status" title={connection.label}>
    <span class="icon" style:--icon={`url("${connection.icon}")`} aria-hidden="true"></span>
    <span class="visually-hidden">{connection.label}</span>
  </span>
  {#if keepScreenOn.supported}
    <button
      class="wake"
      type="button"
      aria-pressed={keepScreenOn.enabled}
      title={keepScreenOn.error ?? undefined}
      onclick={() => keepScreenOn.toggle()}
    >
      Screen on
    </button>
  {/if}
</header>

{#if $gone}
  <main class="page gone">
    <h1>This list no longer exists</h1>
    <p>It has expired, or the person who shared it deleted it.</p>
  </main>
{:else}
  <ShareNotice />
  {@render children()}
{/if}

<div class="banners">
  <InstallBanner />
  <!-- Also registers the service worker, which guests don't have. -->
  {#if !shareId}<UpdateBanner />{/if}
</div>

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: max(8px, env(safe-area-inset-top)) 12px 8px;
    background: var(--bg);
    border-bottom: 1px solid var(--border);
  }

  /* The name shows only if it fits. The brand gives up its space first; the name then
     wraps to a second line, which is cut off but still there for screen readers. */
  .brand {
    display: flex;
    flex-wrap: wrap;
    flex: 0 100000 auto;
    column-gap: 6px;
    min-width: 44px;
    height: 44px;
    overflow: hidden;
    padding: 0 4px;
    font-size: 1.3rem;
    font-weight: 800;
    line-height: 44px;
    text-decoration: none;
  }

  .brand img {
    margin: 6px 0;
  }

  .status {
    position: relative;
    flex: none;
    margin-left: auto;
    color: var(--muted);
  }

  .status.online {
    color: var(--accent);
  }

  .status.offline {
    color: var(--danger);
  }

  /* As in `ItemIcon`: the outline is a mask, so it takes the status colour. */
  .icon {
    display: block;
    width: 36px;
    height: 36px;
    background: currentColor;
    mask: var(--icon) center / contain no-repeat;
    forced-color-adjust: none;
  }

  .wake {
    flex: none;
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid var(--border);
    border-radius: 22px;
    background: var(--surface);
    font-size: 0.9rem;
    font-weight: 600;
  }

  .wake[aria-pressed='true'] {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-text);
  }

  .gone {
    margin-top: 20vh;
    text-align: center;
  }

  .gone h1 {
    margin: 0;
    font-size: 1.3rem;
  }

  .gone p {
    color: var(--muted);
  }

  .banners {
    position: fixed;
    left: 12px;
    right: 12px;
    bottom: calc(96px + env(safe-area-inset-bottom));
    z-index: 20;
    display: grid;
    gap: 8px;
    max-width: 616px;
    margin: 0 auto;
  }
</style>
