<script lang="ts">
  import { findCategory, findSubcategory, seedItems } from '@grocry/shared';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';
  import { itemIcon } from '#lib/itemIcons.ts';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import Dialog from '#lib/ui/Dialog.svelte';
  import ItemForm, { type ItemFormValue } from '#lib/ui/ItemForm.svelte';

  const { state: appState, loaded, actions } = getGrocry();
  const item = $derived($appState.items.get(page.params.id ?? ''));

  const originalColors = $derived(seedItems.find((s) => s.id === item?.id)?.colors ?? []);

  // Return to the subcategory in edit mode, where the user came from.
  const backTo = (path: readonly [string, string]) =>
    resolve('/add/[category]/[sub]?edit', { category: path[0], sub: path[1] });

  const back = (path: readonly [string, string]) =>
    goto(resolve('/add/[category]/[sub]?edit', { category: path[0], sub: path[1] }));

  async function save(value: ItemFormValue) {
    if (!item) return;
    const patch: Parameters<typeof actions.updateItem>[1] = {};
    if (value.title !== item.title) patch.title = value.title;
    if (value.hint !== item.hint) patch.hint = value.hint;
    if (value.path[0] !== item.path[0] || value.path[1] !== item.path[1]) patch.path = value.path;
    if (value.colors.join() !== item.colors.join()) patch.colors = value.colors;
    if (value.icon !== undefined && value.icon !== (item.icon ?? itemIcon(item)))
      patch.icon = value.icon;
    if (Object.keys(patch).length > 0) await actions.updateItem(item.id, patch);
    await back(value.path);
  }

  let confirmingDelete = $state(false);

  async function remove() {
    if (!item) return;
    const path = item.path;
    await actions.deleteItem(item.id);
    await back(path);
  }
</script>

<svelte:head><title>Edit {item?.title ?? 'item'} · Grocry</title></svelte:head>

<main class="page">
  {#if !$loaded}
    <p class="meta">Loading…</p>
  {:else if item && !item.deleted}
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
        initial={{
          title: item.title,
          hint: item.hint,
          path: [item.path[0], item.path[1]],
          colors: [...item.colors],
          icon: item.icon ?? itemIcon(item),
        }}
        {originalColors}
        submitLabel="Save"
        onsubmit={save}
      />
    {/key}
    <p class="meta">{item.source === 'seed' ? 'Built-in item' : 'Custom item'}</p>
    <div class="more">
      <a class="btn" href={resolve(`/items/new?from=${encodeURIComponent(item.id)}`)}>
        Duplicate item
      </a>
      <button class="btn danger" type="button" onclick={() => (confirmingDelete = true)}>
        Delete item
      </button>
    </div>
    {#if confirmingDelete}
      <Dialog
        title="Delete “{item.title}”?"
        message="It is removed for everyone sharing the list. You can restore it later from Edit."
        actions={[{ label: 'Delete', danger: true, run: remove }]}
        onclose={() => (confirmingDelete = false)}
      />
    {/if}
  {:else}
    <p>Item not found. <a href={resolve('/add')}>Back to categories</a></p>
  {/if}
</main>

<style>
  .meta {
    color: var(--muted);
    font-size: 0.85rem;
  }

  .more {
    display: grid;
    gap: 10px;
  }
</style>
