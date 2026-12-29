<script lang="ts">
  import { DEFAULT_LIST_ID, completedItems, itemColors } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { getGrocry } from '#lib/data/index.ts';
  import { tint } from '#lib/tint.ts';
  import ItemIcon from '#lib/ui/ItemIcon.svelte';
  import { groupedList } from '#lib/view.ts';

  const { state: appState, actions } = getGrocry();
  const groups = $derived(groupedList($appState));
  const completedCount = $derived(completedItems($appState, DEFAULT_LIST_ID).length);
</script>

<svelte:head><title>Shopping list · Grocry</title></svelte:head>

<main class="page">
  <h1 class="visually-hidden">Shopping list</h1>
  {#if groups.length === 0}
    <div class="empty">
      <p>Your list is empty.</p>
      <a class="btn primary" href={resolve('/add')}>Add items</a>
    </div>
  {:else}
    {#each groups as group (group.category?.id ?? 'other')}
      <section>
        <h2>{group.category?.title ?? 'Other'}</h2>
        <ul>
          {#each group.rows as row (row.itemId)}
            <li>
              <button
                type="button"
                class="row tinted"
                style={tint(itemColors(row.item))}
                aria-label="Check off {row.item.title}"
                onclick={() => actions.checkOff(row.itemId)}
              >
                <span class="tick" aria-hidden="true"></span>
                <span class="text">
                  <span class="title">{row.item.title}</span>
                  {#if row.item.hint}<span class="hint">{row.item.hint}</span>{/if}
                </span>
                <ItemIcon itemId={row.itemId} />
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</main>

<div class="fab-bar">
  <a class="btn" href={resolve('/completed')}>
    Completed{#if completedCount > 0}<span class="count">&nbsp;({completedCount})</span>{/if}
  </a>
  <a class="btn primary" href={resolve('/add')}>Add</a>
</div>

<style>
  .empty {
    display: grid;
    justify-items: center;
    gap: 12px;
    margin-top: 25vh;
    color: var(--muted);
  }

  h2 {
    margin: 18px 4px 8px;
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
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
    background: var(--surface);
    text-align: left;
  }

  .row:active {
    background: var(--border);
  }

  .tick {
    flex: none;
    width: 28px;
    height: 28px;
    border: 2px solid var(--muted);
    border-radius: 50%;
  }

  .row:active .tick {
    background: var(--accent);
    border-color: var(--accent);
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
  }

  .hint {
    font-size: 0.85rem;
    color: var(--muted);
  }
</style>
