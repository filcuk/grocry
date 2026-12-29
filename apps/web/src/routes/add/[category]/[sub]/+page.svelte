<script lang="ts">
  import { findCategory, findSubcategory, type CatalogueItem } from '@grocry/shared';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';
  import BottomBar from '#lib/ui/BottomBar.svelte';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import Dialog from '#lib/ui/Dialog.svelte';
  import ItemTile from '#lib/ui/ItemTile.svelte';
  import { deletedItemsAt, itemsAt, onListIds } from '#lib/view.ts';

  const { state: appState, actions } = getGrocry();
  const categoryId = $derived(page.params.category ?? '');
  const subId = $derived(page.params.sub ?? '');
  const category = $derived(findCategory(categoryId));
  const sub = $derived(findSubcategory(categoryId, subId));
  const items = $derived(itemsAt($appState, categoryId, subId));
  const onList = $derived(onListIds($appState));
  // Kept in the URL so returning from the edit form stays in edit mode.
  const editing = $derived(page.url.searchParams.has('edit'));

  const deleted = $derived(editing ? deletedItemsAt($appState, categoryId, subId) : []);
  /** The deleted item the dialog is about. */
  let selected = $state.raw<CatalogueItem | null>(null);

  function tap(itemId: string) {
    if (editing) return goto(resolve('/items/[id]', { id: itemId }));
    return onList.has(itemId) ? actions.removeFromList(itemId) : actions.addToList(itemId);
  }

  function toggleEditing() {
    const params = { category: categoryId, sub: subId };
    return goto(
      editing
        ? resolve('/add/[category]/[sub]', params)
        : resolve('/add/[category]/[sub]?edit', params),
      { replace: true, reset: false },
    );
  }
</script>

<svelte:head><title>{sub?.title ?? 'Not found'} · Grocry</title></svelte:head>

<main class="page">
  {#if category && sub}
    <Breadcrumb
      crumbs={[
        { label: 'List', href: resolve('/') },
        { label: 'Add', href: resolve('/add') },
        { label: category.title, href: resolve('/add/[category]', { category: category.id }) },
        { label: sub.title },
      ]}
    />
    {#if editing}
      <p class="mode" role="status">Tap an item to edit it, or add a new one.</p>
    {:else if items.length === 0}
      <p class="mode">No items here. Tap Edit to add one.</p>
    {/if}
    <ul class="tiles">
      {#each items as item (item.id)}
        <li>
          <ItemTile {item} added={onList.has(item.id)} {editing} onclick={() => tap(item.id)} />
        </li>
      {/each}
      {#if editing}
        <li>
          <a
            class="tile new"
            href={resolve(`/items/new?path=${encodeURIComponent(`${category.id}/${sub.id}`)}`)}
          >
            <span class="title">New item…</span>
          </a>
        </li>
      {/if}
    </ul>
    {#if deleted.length > 0}
      <section aria-labelledby="deleted-heading">
        <h2 id="deleted-heading">Deleted items</h2>
        <ul class="tiles">
          {#each deleted as item (item.id)}
            <li>
              <ItemTile {item} added={false} deleted onclick={() => (selected = item)} />
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {:else}
    <p>Not found. <a href={resolve('/add')}>Back to categories</a></p>
  {/if}
</main>

{#if selected}
  {const { id, title } = $derived(selected)}
  <Dialog
    title="Restore “{title}”?"
    message="Deleting it forever removes it for everyone sharing the list and can’t be undone."
    actions={[
      { label: 'Restore', run: () => actions.restoreItem(id) },
      { label: 'Delete forever', danger: true, run: () => actions.purgeItem(id) },
    ]}
    onclose={() => (selected = null)}
  />
{/if}

<BottomBar
  links={['home', 'completed', 'done']}
  edit={category && sub ? { active: editing, toggle: toggleEditing } : undefined}
/>

<style>
  .mode {
    margin: -6px 4px 12px;
    color: var(--muted);
  }

  h2 {
    margin: 28px 4px 10px;
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }

  .new {
    border-style: dashed;
    color: var(--muted);
  }
</style>
