<script lang="ts">
  import { findCategory, findSubcategory, itemColors } from '@grocry/shared';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import { tint } from '#lib/tint.ts';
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
        {const added = $derived(onList.has(item.id))}
        <li>
          <button
            type="button"
            class={['tile', 'tinted', { added, editing }]}
            style={tint(itemColors(item))}
            aria-pressed={editing ? undefined : added}
            aria-label={editing ? `Edit ${item.title}` : undefined}
            onclick={() => tap(item.id)}
          >
            <span class="title">{item.title}</span>
            {#if item.hint}<span class="hint">{item.hint}</span>{/if}
            {#if added}<span class="badge" aria-hidden="true">✓</span>{/if}
          </button>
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

  .tile.added {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  .tile.editing {
    border-style: dashed;
    border-color: var(--text);
  }

  .new {
    border-style: dashed;
    color: var(--muted);
  }
</style>
