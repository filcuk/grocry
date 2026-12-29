<script lang="ts">
  import { DEFAULT_LIST_ID, completedItems, itemColors } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { getGrocry } from '#lib/data/index.ts';
  import BottomBar from '#lib/ui/BottomBar.svelte';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import Dialog from '#lib/ui/Dialog.svelte';
  import ItemIcon from '#lib/ui/ItemIcon.svelte';
  import { itemIcon } from '#lib/itemIcons.ts';
  import { tint } from '#lib/tint.ts';

  const { state: appState, actions } = getGrocry();
  const entries = $derived(completedItems($appState, DEFAULT_LIST_ID));

  let confirmingClear = $state(false);
</script>

<svelte:head><title>Completed · Grocry</title></svelte:head>

<main class="page">
  <Breadcrumb crumbs={[{ label: 'List', href: resolve('/') }, { label: 'Completed' }]} />

  {#if entries.length === 0}
    <p class="empty">Nothing checked off yet.</p>
  {:else}
    <p class="help">Tap an item to put it back on the list.</p>
    <ul>
      {#each entries as entry (entry.itemId)}
        <li>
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
    text-decoration-color: var(--muted);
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
