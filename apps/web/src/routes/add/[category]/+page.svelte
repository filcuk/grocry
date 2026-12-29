<script lang="ts">
  import { findCategory } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';
  import BottomBar from '#lib/ui/BottomBar.svelte';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import { tint } from '#lib/tint.ts';
  import { countOnList } from '#lib/view.ts';

  const { state: appState } = getGrocry();
  const category = $derived(findCategory(page.params.category ?? ''));
</script>

<svelte:head><title>{category?.title ?? 'Not found'} · Grocry</title></svelte:head>

<main class="page">
  {#if category}
    <Breadcrumb
      crumbs={[
        { label: 'List', href: resolve('/') },
        { label: 'Add', href: resolve('/add') },
        { label: category.title },
      ]}
    />
    <ul class="tiles">
      {#each category.subcategories as sub (sub.id)}
        {const count = $derived(countOnList($appState, category.id, sub.id))}
        <li>
          <a
            class="tile tinted"
            style={tint([category.color])}
            href={resolve('/add/[category]/[sub]', { category: category.id, sub: sub.id })}
          >
            <span class="title">{sub.title}</span>
            {#if count > 0}<span class="badge" aria-label="{count} on list">{count}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <p>Category not found. <a href={resolve('/add')}>Back to categories</a></p>
  {/if}
</main>

<BottomBar links={['home', 'completed', 'done']} />
