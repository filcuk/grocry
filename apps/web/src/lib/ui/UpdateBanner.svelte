<script lang="ts">
  import { useRegisterSW } from 'virtual:pwa-register/svelte';

  // Registers the service worker; a new version waits until the user reloads,
  // so the app never refreshes itself mid-shop.
  const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW({
    onRegisterError: (error: unknown) => console.error('Service worker registration failed', error),
  });
</script>

{#if $needRefresh}
  <div class="banner" role="status">
    <span>A new version is available.</span>
    <button class="btn primary" type="button" onclick={() => updateServiceWorker()}>Reload</button>
    <button class="btn" type="button" onclick={() => needRefresh.set(false)}>Later</button>
  </div>
{:else if $offlineReady}
  <div class="banner" role="status">
    <span>Ready to work offline.</span>
    <button class="btn" type="button" onclick={() => offlineReady.set(false)}>OK</button>
  </div>
{/if}

<style>
  .banner {
    position: fixed;
    left: 12px;
    right: 12px;
    bottom: calc(96px + env(safe-area-inset-bottom));
    z-index: 20;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    max-width: 616px;
    margin: 0 auto;
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.2);
  }

  span {
    flex: 1 1 160px;
  }
</style>
