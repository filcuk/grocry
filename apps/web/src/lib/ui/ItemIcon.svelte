<script lang="ts">
  import { asset } from '$app/paths';
  import type { AssetPath } from '$app/types';

  /** Icon code from the bundled set; renders nothing without one. */
  let { icon }: { icon: string | undefined } = $props();
</script>

{#if icon}
  <span
    class="item-icon"
    style="--icon: url('{asset(`item-icons/${icon}.svg` as AssetPath)}')"
    aria-hidden="true"
  ></span>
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
