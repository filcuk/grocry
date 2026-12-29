<script lang="ts">
  import { findIcon, iconGroups } from '#lib/iconCatalogue.ts';
  import ItemIcon from './ItemIcon.svelte';

  let {
    icon,
    suggested,
    onpick,
  }: {
    /** Current icon code; empty or undefined for none. */
    icon: string | undefined;
    /** Codes matching the item's name, best first. */
    suggested: readonly string[];
    /** Called with a code, or an empty string for no icon. */
    onpick: (code: string) => void;
  } = $props();

  let open = $state(false);

  function pick(code: string) {
    onpick(code);
    open = false;
  }
</script>

{#snippet choice(code: string)}
  <button
    type="button"
    class="choice"
    aria-label={findIcon(code)?.name}
    title={findIcon(code)?.name}
    aria-pressed={icon === code}
    onclick={() => pick(code)}
  >
    <ItemIcon icon={code} />
  </button>
{/snippet}

<fieldset>
  <legend>Icon <small>{(icon && findIcon(icon)?.name) || 'None'}</small></legend>

  {#if suggested.length > 0}
    <div class="grid" role="group" aria-label="Suggested icons">
      {#each suggested as code (code)}{@render choice(code)}{/each}
    </div>
  {/if}

  <div class="buttons">
    <button class="btn" type="button" aria-expanded={open} onclick={() => (open = !open)}>
      {open ? 'Hide icons' : 'All icons'}
    </button>
    {#if icon}
      <button class="btn" type="button" onclick={() => pick('')}>No icon</button>
    {/if}
  </div>

  {#if open}
    {#each iconGroups as group (group.title)}
      <div role="group" aria-label={group.title}>
        <p>{group.title}</p>
        <div class="grid">
          {#each group.icons as i (i.code)}{@render choice(i.code)}{/each}
        </div>
      </div>
    {/each}
    <p class="credit">
      Icons: <a href="https://openmoji.org" target="_blank" rel="noreferrer">OpenMoji</a>,
      <a
        href="https://creativecommons.org/licenses/by-sa/4.0/"
        target="_blank"
        rel="license noreferrer"
      >
        CC BY-SA 4.0
      </a>
    </p>
  {/if}
</fieldset>

<style>
  fieldset {
    display: grid;
    gap: 10px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 6px;
    padding: 0;
    font-weight: 600;
  }

  small,
  p {
    font-weight: 400;
    font-size: 0.85rem;
    color: var(--muted);
  }

  p {
    margin: 0 0 4px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(50px, 1fr));
    gap: 5px;
  }

  .choice {
    display: grid;
    place-items: center;
    height: 50px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
  }

  .choice[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  .credit {
    margin: 0;
  }

  .credit a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .btn {
    font-size: 0.9rem;
  }
</style>
