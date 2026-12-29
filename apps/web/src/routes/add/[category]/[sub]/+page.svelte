<script lang="ts">
  import { findCategory, findSubcategory } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import { itemsAt, onListIds } from '#lib/view.ts';

  const { state: appState, actions } = getGrocry();
  const categoryId = $derived(page.params.category ?? '');
  const subId = $derived(page.params.sub ?? '');
  const category = $derived(findCategory(categoryId));
  const sub = $derived(findSubcategory(categoryId, subId));
  const items = $derived(itemsAt($appState, categoryId, subId));
  const onList = $derived(onListIds($appState));

  function toggle(itemId: string) {
    return onList.has(itemId) ? actions.removeFromList(itemId) : actions.addToList(itemId);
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
    <ul class="tiles">
      {#each items as item (item.id)}
        {const added = $derived(onList.has(item.id))}
        <li class="item">
          <button
            type="button"
            class={['tile', { added }]}
            aria-pressed={added}
            onclick={() => toggle(item.id)}
          >
            {item.title}
            {#if item.hint}<span class="hint">{item.hint}</span>{/if}
            {#if added}<span class="badge">On list</span>{/if}
          </button>
          <a class="edit" href={resolve('/items/[id]', { id: item.id })}>
            Edit<span class="visually-hidden"> {item.title}</span>
          </a>
        </li>
      {/each}
      <li>
        <a
          class="tile new"
          href={resolve(`/items/new?path=${encodeURIComponent(`${category.id}/${sub.id}`)}`)}
        >
          New item…
        </a>
      </li>
    </ul>
  {:else}
    <p>Not found. <a href={resolve('/add')}>Back to categories</a></p>
  {/if}
</main>

<a class="btn primary fab" href={resolve('/')}>Done</a>

<style>
  .item {
    position: relative;
  }

  .tile {
    padding-bottom: 36px;
  }

  .tile.added {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  .edit {
    position: absolute;
    left: 6px;
    bottom: 4px;
    padding: 6px 8px;
    font-size: 0.8rem;
    color: var(--muted);
  }

  .new {
    padding-bottom: 14px;
    border-style: dashed;
    color: var(--muted);
  }
</style>
