<script lang="ts">
  import { ONE_OFF_PATH, categories } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { getGrocry } from '#lib/data/index.ts';
  import BottomBar from '#lib/ui/BottomBar.svelte';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import Dialog from '#lib/ui/Dialog.svelte';
  import ItemTile from '#lib/ui/ItemTile.svelte';
  import { tint } from '#lib/tint.ts';
  import { countOnList, onListIds, searchItems } from '#lib/view.ts';

  const { state: appState, actions } = getGrocry();

  // Never focused automatically: the keyboard only opens when the user taps the box.
  let query = $state('');
  const trimmed = $derived(query.trim());
  const results = $derived(searchItems($appState, query));
  const onList = $derived(onListIds($appState));

  /** Name typed in the "One off" dialog, which is open unless this is null. */
  let oneOff = $state<string | null>(null);
  const oneOffCount = $derived(countOnList($appState, ONE_OFF_PATH[0]));

  function toggle(itemId: string) {
    return onList.has(itemId) ? actions.removeFromList(itemId) : actions.addToList(itemId);
  }

  function onkeydown(event: KeyboardEvent) {
    const input = event.currentTarget as HTMLInputElement;
    if (event.key === 'Enter') input.blur();
    if (event.key === 'Escape') {
      query = '';
      input.blur();
    }
  }
</script>

<svelte:head><title>Add items · Grocry</title></svelte:head>

<main class="page">
  <Breadcrumb crumbs={[{ label: 'List', href: resolve('/') }, { label: 'Add' }]} />

  <form class="search" role="search" onsubmit={(e) => e.preventDefault()}>
    <label class="visually-hidden" for="search">Search items</label>
    <input
      id="search"
      type="search"
      placeholder="Search items"
      enterkeyhint="search"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      maxlength="100"
      bind:value={query}
      {onkeydown}
    />
    {#if query}
      <button class="clear" type="button" onclick={() => (query = '')}>Clear</button>
    {/if}
  </form>

  {#if trimmed}
    <ul class="tiles" aria-label="Search results">
      {#each results as { item, where } (item.id)}
        <li>
          <ItemTile
            {item}
            note={where}
            added={onList.has(item.id)}
            onclick={() => toggle(item.id)}
          />
        </li>
      {/each}
      <li>
        <a class="tile new" href={resolve(`/items/new?title=${encodeURIComponent(trimmed)}`)}>
          <span class="title">Create “{trimmed}”…</span>
        </a>
      </li>
    </ul>
    {#if results.length === 0}
      <p class="none">No items match.</p>
    {/if}
  {:else}
    <ul class="tiles">
      {#each categories as category (category.id)}
        {const count = $derived(countOnList($appState, category.id))}
        <li>
          <a
            class="tile tinted"
            style={tint([category.color])}
            href={resolve('/add/[category]', { category: category.id })}
          >
            <span class="title">{category.title}</span>
            {#if count > 0}<span class="badge" aria-label="{count} on list">{count}</span>{/if}
          </a>
        </li>
      {/each}
      <li>
        <button class="tile" type="button" onclick={() => (oneOff = '')}>
          <span class="title">One off</span>
          <span class="hint">Type an item</span>
          {#if oneOffCount > 0}
            <span class="badge" aria-label="{oneOffCount} on list">{oneOffCount}</span>
          {/if}
        </button>
      </li>
    </ul>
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
</main>

{#if oneOff !== null}
  {const title = $derived(oneOff.trim())}
  <Dialog
    title="Add a one-off item"
    message="It goes on the list, but not in the catalogue."
    actions={[{ label: 'Add', disabled: !title, run: () => actions.addOneOff(title) }]}
    onclose={() => (oneOff = null)}
  >
    <input
      class="one-off"
      type="text"
      aria-label="Item name"
      enterkeyhint="done"
      autocomplete="off"
      maxlength="100"
      bind:value={oneOff}
    />
  </Dialog>
{/if}

<BottomBar links={['completed', 'done']} />

<style>
  .search {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }

  input {
    flex: 1;
    min-width: 0;
    min-height: 52px;
    padding: 0 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .one-off {
    width: 100%;
    margin-top: 16px;
  }

  .clear {
    min-height: 52px;
    padding: 0 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    font-weight: 600;
  }

  .new {
    border-style: dashed;
    color: var(--muted);
  }

  .credit {
    margin: 20px 4px 0;
    font-size: 0.8rem;
    color: var(--muted);
  }

  .credit a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  .none {
    color: var(--muted);
  }
</style>
