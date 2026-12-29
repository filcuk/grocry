<script lang="ts">
  import '../app.css';
  import { resolve } from '$app/paths';
  import { getGrocry } from '#lib/data/index.ts';
  import UpdateBanner from '#lib/ui/UpdateBanner.svelte';
  import { KeepScreenOn } from '#lib/wakeLock.svelte.ts';

  let { children } = $props();

  const { status, pending } = getGrocry();
  const keepScreenOn = new KeepScreenOn();

  const statusLabel = $derived(
    $status === 'online'
      ? $pending > 0
        ? 'Syncing…'
        : 'Synced'
      : $status === 'connecting'
        ? 'Connecting…'
        : $pending > 0
          ? `Offline · ${$pending} unsent`
          : 'Offline',
  );
</script>

<header>
  <a class="brand" href={resolve('/')}>
    <img src="/icons/logo.svg" alt="" width="32" height="32" />
    <span class="name">Grocry</span>
  </a>
  <span class={['status', { online: $status === 'online' }]} role="status">{statusLabel}</span>
  {#if keepScreenOn.supported}
    <button
      class="wake"
      type="button"
      aria-pressed={keepScreenOn.enabled}
      title={keepScreenOn.error ?? undefined}
      onclick={() => keepScreenOn.toggle()}
    >
      Keep screen on
    </button>
  {/if}
</header>

{@render children()}

<UpdateBanner />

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
    flex: 1 1 auto;
    font-size: 0.85rem;
    color: var(--muted);
  }

  .status.online {
    color: var(--accent);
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
</style>
