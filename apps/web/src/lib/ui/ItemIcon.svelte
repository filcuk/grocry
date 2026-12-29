<script lang="ts">
  import { itemIcon } from '#lib/itemIcons.ts';

  let { itemId }: { itemId: string } = $props();

  const icon = $derived(itemIcon(itemId));
</script>

{#if icon}
  <span class="item-icon" style="--icon: url('/item-icons/{icon}.svg')" aria-hidden="true"></span>
{/if}

<style>
  /* The outline is a mask filled with the text colour, so it follows light and dark mode. */
  .item-icon {
    flex: none;
    width: 40px;
    height: 40px;
    background: currentColor;
    mask: var(--icon) center / contain no-repeat;
    opacity: 0.75;
    pointer-events: none;
    forced-color-adjust: none;
  }
</style>
