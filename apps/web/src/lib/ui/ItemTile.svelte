<script lang="ts">
  import { itemColors, type CatalogueItem } from '@grocry/shared';
  import { itemIcon } from '#lib/itemIcons.ts';
  import { tint } from '#lib/tint.ts';
  import ItemIcon from '#lib/ui/ItemIcon.svelte';

  let {
    item,
    added,
    editing = false,
    note,
    onclick,
  }: {
    item: CatalogueItem;
    added: boolean;
    editing?: boolean;
    /** Second line; defaults to the item's hint. */
    note?: string | undefined;
    onclick: () => void;
  } = $props();

  const secondLine = $derived(note ?? item.hint);
</script>

<button
  type="button"
  class={['tile', 'tinted', { added, editing }]}
  style={tint(itemColors(item))}
  aria-pressed={editing ? undefined : added}
  aria-label={editing ? `Edit ${item.title}` : undefined}
  {onclick}
>
  <span class="title">{item.title}</span>
  {#if secondLine}<span class="hint">{secondLine}</span>{/if}
  <ItemIcon icon={itemIcon(item)} />
  {#if added}<span class="badge" aria-hidden="true">✓</span>{/if}
</button>

<style>
  .added {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  .editing {
    border-style: dashed;
    border-color: var(--text);
  }
</style>
