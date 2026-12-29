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
  <a class="brand" href={resolve('/')}>Grocry</a>
  <span class={['status', { online: $status === 'online' }]} role="status">{statusLabel}</span>
  {#if keepScreenOn.supported}
    <button
      class="wake"
      type="button"
      aria-pressed={keepScreenOn.enabled}
      title={keepScreenOn.error ?? undefined}
      onclick={() => keepScreenOn.toggle()}
    >
      Screen {keepScreenOn.enabled ? 'on' : 'auto'}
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

  .brand {
    font-size: 1.3rem;
    font-weight: 800;
    text-decoration: none;
    padding: 8px 4px;
  }

  .status {
    flex: 1;
    font-size: 0.85rem;
    color: var(--muted);
  }

  .status.online {
    color: var(--accent);
  }

  .wake {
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
