<script lang="ts">
  import { categories, isValidPath } from '@grocry/shared';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';
  import { duplicateOf } from '#lib/duplicate.ts';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import ItemForm, { type ItemFormValue } from '#lib/ui/ItemForm.svelte';

  const { state: appState, loaded, actions } = getGrocry();

  // Set by "Duplicate" on the edit screen: prefill everything from that item.
  const sourceId = page.url.searchParams.get('from');
  const source = $derived(sourceId ? $appState.items.get(sourceId) : undefined);

  // Prefilled from the add screen's search ("Create …").
  const initialTitle = (page.url.searchParams.get('title') ?? '').slice(0, 100);
  const [catParam = '', subParam = ''] = (page.url.searchParams.get('path') ?? '').split('/');
  const fallback = categories[0]!;
  const initialPath: [string, string] = isValidPath([catParam, subParam])
    ? [catParam, subParam]
    : [fallback.id, fallback.subcategories[0]!.id];

  async function create(value: ItemFormValue) {
    const event = await actions.createItem({
      title: value.title,
      path: value.path,
      ...(value.hint ? { hint: value.hint } : {}),
      ...(value.colors.length > 0 ? { colors: value.colors } : {}),
      ...(value.icon !== undefined ? { icon: value.icon } : {}),
    });
    await actions.addToList(event.itemId);
    await goto(resolve('/add/[category]/[sub]', { category: value.path[0], sub: value.path[1] }));
  }
</script>

<svelte:head><title>New item · Grocry</title></svelte:head>

<main class="page">
  <Breadcrumb
    crumbs={[
      { label: 'List', href: resolve('/') },
      { label: 'Add', href: resolve('/add') },
      { label: 'New item' },
    ]}
  />
  {#if sourceId && !$loaded}
    <p>Loading…</p>
  {:else}
    <ItemForm
      initial={source
        ? duplicateOf(source)
        : { title: initialTitle, hint: '', path: initialPath, colors: [] }}
      autoIcon
      submitLabel="Create and add to list"
      onsubmit={create}
    />
  {/if}
</main>
