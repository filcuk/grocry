<script lang="ts">
  import { page } from '$app/state';
  import { installPrompt } from '#lib/installPrompt.svelte.ts';

  const directions = {
    prompt: 'It opens full screen and works offline.',
    firefox: 'Open the browser menu and choose “Install” or “Add to Home screen”.',
    ios: 'Tap Share, then “Add to Home Screen”.',
  };

  const install = () =>
    installPrompt.install().catch((err: unknown) => console.warn('Failed to install', err));
</script>

<!-- Only on the list, so it never covers the catalogue or the item form. -->
{#if installPrompt.method && installPrompt.available && installPrompt.bannerOpen && page.route.id === '/'}
  <div class="banner" role="status">
    <span><strong>Install Grocry on your phone.</strong> {directions[installPrompt.method]}</span>
    <div class="buttons">
      {#if installPrompt.method === 'prompt'}
        <button class="btn primary" type="button" onclick={install}>Install</button>
        <button class="btn" type="button" onclick={() => installPrompt.dismiss()}>No thanks</button>
      {:else}
        <button class="btn" type="button" onclick={() => installPrompt.dismiss()}>Got it</button>
      {/if}
    </div>
  </div>
{/if}

<style>
  /* Wrap together, below the text. */
  .buttons {
    display: flex;
    gap: 8px;
    margin-left: auto;
  }
</style>
