<script lang="ts">
  import { findCategory, findSubcategory } from '@grocry/shared';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import ItemForm, { type ItemFormValue } from '#lib/ui/ItemForm.svelte';

  const { state: appState, actions } = getGrocry();
  const item = $derived($appState.items.get(page.params.id ?? ''));

  // Return to the subcategory in edit mode, where the user came from.
  const backTo = (path: readonly [string, string]) =>
    resolve('/add/[category]/[sub]?edit', { category: path[0], sub: path[1] });

  const back = (path: readonly [string, string]) =>
    goto(resolve('/add/[category]/[sub]?edit', { category: path[0], sub: path[1] }));

  async function save(value: ItemFormValue) {
    if (!item) return;
    const patch: { title?: string; hint?: string; path?: [string, string] } = {};
    if (value.title !== item.title) patch.title = value.title;
    if (value.hint !== item.hint) patch.hint = value.hint;
    if (value.path[0] !== item.path[0] || value.path[1] !== item.path[1]) patch.path = value.path;
    if (Object.keys(patch).length > 0) await actions.updateItem(item.id, patch);
    await back(value.path);
  }

  async function remove() {
    if (!item) return;
    if (!confirm(`Delete “${item.title}” from the catalogue?`)) return;
    const path = item.path;
    await actions.deleteItem(item.id);
    await back(path);
  }
</script>

<svelte:head><title>Edit {item?.title ?? 'item'} · Grocry</title></svelte:head>

<main class="page">
  {#if item && !item.deleted}
    {const category = $derived(findCategory(item.path[0]))}
    {const sub = $derived(findSubcategory(item.path[0], item.path[1]))}
    <Breadcrumb
      crumbs={[
        { label: 'List', href: resolve('/') },
        { label: 'Add', href: resolve('/add') },
        ...(category && sub ? [{ label: sub.title, href: backTo(item.path) }] : []),
        { label: `Edit ${item.title}` },
      ]}
    />
    {#key item.id}
      <ItemForm
        initial={{ title: item.title, hint: item.hint, path: [item.path[0], item.path[1]] }}
        submitLabel="Save"
        onsubmit={save}
      />
    {/key}
    <p class="meta">{item.source === 'seed' ? 'Built-in item' : 'Custom item'}</p>
    <button class="btn danger" type="button" onclick={remove}>Delete item</button>
  {:else}
    <p>Item not found. <a href={resolve('/add')}>Back to categories</a></p>
  {/if}
</main>

<style>
  .meta {
    color: var(--muted);
    font-size: 0.85rem;
  }

  .btn.danger {
    width: 100%;
  }
</style>
