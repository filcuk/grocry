<script lang="ts">
  import { categories } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { getGrocry } from '#lib/data/index.ts';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import { tint } from '#lib/tint.ts';
  import { countOnList } from '#lib/view.ts';

  const { state: appState } = getGrocry();
</script>

<svelte:head><title>Add items · Grocry</title></svelte:head>

<main class="page">
  <Breadcrumb crumbs={[{ label: 'List', href: resolve('/') }, { label: 'Add' }]} />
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
  </ul>
</main>

<a class="btn primary fab" href={resolve('/')}>Done</a>
