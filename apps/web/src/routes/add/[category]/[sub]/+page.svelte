<script lang="ts">
  import { findCategory, findSubcategory } from '@grocry/shared';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import ItemTile from '#lib/ui/ItemTile.svelte';
  import { itemsAt, onListIds } from '#lib/view.ts';

  const { state: appState, actions } = getGrocry();
  const categoryId = $derived(page.params.category ?? '');
  const subId = $derived(page.params.sub ?? '');
  const category = $derived(findCategory(categoryId));
  const sub = $derived(findSubcategory(categoryId, subId));
  const items = $derived(itemsAt($appState, categoryId, subId));
  const onList = $derived(onListIds($appState));
  // Kept in the URL so returning from the edit form stays in edit mode.
  const editing = $derived(page.url.searchParams.has('edit'));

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
      <p class="mode" role="status">Tap an item to edit it.</p>
    {/if}
    <ul class="tiles">
      {#each items as item (item.id)}
        <li>
          <ItemTile {item} added={onList.has(item.id)} {editing} onclick={() => tap(item.id)} />
        </li>
      {/each}
      <li>
        <a
          class="tile new"
          href={resolve(`/items/new?path=${encodeURIComponent(`${category.id}/${sub.id}`)}`)}
        >
          <span class="title">New item…</span>
        </a>
      </li>
    </ul>
  {:else}
    <p>Not found. <a href={resolve('/add')}>Back to categories</a></p>
  {/if}
</main>

<div class="fab-bar">
  {#if category && sub}
    <button class="btn" type="button" aria-pressed={editing} onclick={toggleEditing}>Edit</button>
  {/if}
  <a class="btn primary" href={resolve('/')}>Done</a>
</div>

<style>
  .mode {
    margin: -6px 4px 12px;
    color: var(--muted);
  }

  .new {
    border-style: dashed;
    color: var(--muted);
  }
</style>
