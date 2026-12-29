<script lang="ts">
  import { useRegisterSW } from 'virtual:pwa-register/svelte';

  // Registers the service worker; a new version waits until the user reloads,
  // so the app never refreshes itself mid-shop.
  const { needRefresh, updateServiceWorker } = useRegisterSW({
    onRegisterError: (error: unknown) => console.error('Service worker registration failed', error),
  });
</script>

{#if $needRefresh}
  <div class="banner" role="status">
    <span>A new version is available.</span>
    <button class="btn primary" type="button" onclick={() => updateServiceWorker()}>Reload</button>
    <button class="btn" type="button" onclick={() => needRefresh.set(false)}>Later</button>
  </div>
{/if}
