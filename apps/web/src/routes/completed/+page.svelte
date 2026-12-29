<script lang="ts">
  import { prefersReducedMotion } from 'svelte/motion';
  import { fade, fly } from 'svelte/transition';
  import { DEFAULT_LIST_ID, completedItems, itemColors } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { closeGap } from '#lib/closeGap.ts';
  import { getGrocry } from '#lib/data/index.ts';
  import BottomBar from '#lib/ui/BottomBar.svelte';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import Dialog from '#lib/ui/Dialog.svelte';
  import ItemIcon from '#lib/ui/ItemIcon.svelte';
  import { itemIcon } from '#lib/itemIcons.ts';
  import { tint } from '#lib/tint.ts';

  const { state: appState, actions } = getGrocry();
  const entries = $derived(completedItems($appState, DEFAULT_LIST_ID));

  // The mirror image of checking off: rows leave to the left, back to the list.
  const duration = $derived(prefersReducedMotion.current ? 0 : 300);
  const slide = $derived({ x: '-100%', duration });

  let confirmingClear = $state(false);
</script>

<svelte:head><title>Completed · Grocry</title></svelte:head>

<main class="page">
  <Breadcrumb crumbs={[{ label: 'List', href: resolve('/') }, { label: 'Completed' }]} />

  {#if entries.length === 0}
    <p class="empty" in:fade={{ delay: duration, duration }}>Nothing checked off yet.</p>
  {:else}
    <p class="help">Tap an item to put it back on the list.</p>
  {/if}
  <!-- Not in the else block: the last item would then vanish without its transition. -->
  <ul>
    {#each entries as entry (entry.itemId)}
      <li out:fly={slide} animate:closeGap={{ duration }}>
        <button
          type="button"
          class="row tinted"
          style={tint(itemColors(entry.item))}
          aria-label="Add {entry.item.title} back to the list"
          onclick={() => actions.addToList(entry.itemId)}
        >
          <span class="tick" aria-hidden="true">✓</span>
          <span class="text">
            <span class="title">{entry.item.title}</span>
            {#if entry.item.hint}<span class="hint">{entry.item.hint}</span>{/if}
          </span>
          <ItemIcon icon={itemIcon(entry.item)} />
        </button>
      </li>
    {/each}
  </ul>
  {#if entries.length > 0}
    <button class="btn danger clear" type="button" onclick={() => (confirmingClear = true)}>
      Clear history
    </button>
  {/if}
</main>

{#if confirmingClear}
  <Dialog
    title="Clear the completed list?"
    message="It is cleared for everyone sharing the list. Items stay in the catalogue."
    actions={[{ label: 'Clear history', danger: true, run: () => actions.clearHistory() }]}
    onclose={() => (confirmingClear = false)}
  />
{/if}

<BottomBar links={['add', 'done']} />

<style>
  /* Clips leaving rows, as on the list screen. */
  .page {
    position: relative;
    overflow-x: clip;
  }

  .empty {
    margin-top: 25vh;
    text-align: center;
    color: var(--muted);
  }

  .help {
    margin: 0 4px 10px;
    color: var(--muted);
  }

  ul {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-height: var(--row);
    padding: 10px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    text-align: left;
  }

  .tick {
    display: grid;
    place-items: center;
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--accent-text);
    font-size: 0.9rem;
  }

  .text {
    display: grid;
    flex: 1;
    min-width: 0;
  }

  .title {
    font-weight: 600;
    font-size: 1.1rem;
    overflow-wrap: anywhere;
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }

  .hint {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 0.85rem;
    color: var(--muted);
  }

  .clear {
    width: 100%;
    margin-top: 24px;
  }
</style>
