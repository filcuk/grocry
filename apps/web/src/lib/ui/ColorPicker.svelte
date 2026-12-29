<script lang="ts">
  import { colorName, palette } from '#lib/palette.ts';
  import { tint } from '#lib/tint.ts';
  import ItemIcon from './ItemIcon.svelte';

  let {
    colors = $bindable(),
    fallback,
    original = [],
    title,
    icon,
  }: {
    /** One colour, two for a gradient, or none to use the category colour. */
    colors: string[];
    /** Category colour, shown while `colors` is empty. */
    fallback: string;
    /** Built-in colours the item can be reset to. */
    original?: readonly string[];
    /** Item name for the preview. */
    title: string;
    /** Icon for the preview. */
    icon?: string | undefined;
  } = $props();

  /** Which colour the palette is editing; the palette is closed when null. */
  let slot = $state<0 | 1 | null>(null);

  const isOriginal = $derived(colors.join() === original.join());

  function pick(hex: string) {
    colors = slot === 1 && colors[0] ? [colors[0], hex] : [hex, ...colors.slice(1)];
  }

  function set(next: readonly string[]) {
    colors = [...next];
    slot = null;
  }
</script>

{#snippet slotButton(index: 0 | 1, label: string, hex: string | undefined)}
  <button
    type="button"
    class="btn slot"
    aria-expanded={slot === index}
    onclick={() => (slot = slot === index ? null : index)}
  >
    <span class={['dot', { none: !hex }]} style:background={hex} aria-hidden="true"></span>
    <span>{label}<small>{hex ? colorName(hex) : 'None'}</small></span>
  </button>
{/snippet}

<fieldset>
  <legend>Colour</legend>
  <div class="preview tinted" style={tint(colors.length > 0 ? colors : [fallback])}>
    <span>
      {title || 'Preview'}
      {#if colors.length === 0}<small>Category colour</small>{/if}
    </span>
    <ItemIcon {icon} />
  </div>

  <div class="slots">
    {@render slotButton(0, 'Colour', colors[0])}
    {#if colors.length > 0}{@render slotButton(1, 'Second colour', colors[1])}{/if}
  </div>

  {#if slot !== null}
    <div class="palette" role="group" aria-label={slot === 0 ? 'Colour' : 'Second colour'}>
      {#each palette as s (s.hex)}
        <button
          type="button"
          class="swatch"
          style:background={s.hex}
          aria-label={s.name}
          aria-pressed={colors[slot] === s.hex}
          onclick={() => pick(s.hex)}
        ></button>
      {/each}
    </div>
  {/if}

  <div class="slots">
    {#if colors.length > 1}
      <button class="btn" type="button" onclick={() => set(colors.slice(0, 1))}>
        Remove second colour
      </button>
    {/if}
    {#if colors.length > 0}
      <button class="btn" type="button" onclick={() => set([])}>Use category colour</button>
    {/if}
    {#if original.length > 0 && !isOriginal}
      <button class="btn" type="button" onclick={() => set(original)}>Reset to original</button>
    {/if}
  </div>
</fieldset>

<style>
  fieldset {
    display: grid;
    gap: 10px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 6px;
    padding: 0;
    font-weight: 600;
  }

  small {
    display: block;
    font-weight: 400;
    font-size: 0.85rem;
    color: var(--muted);
  }

  .preview {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 64px;
    padding: 10px 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .slots {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .slots:empty {
    display: none;
  }

  .btn {
    font-size: 0.9rem;
  }

  .slot {
    flex: 1;
    justify-content: flex-start;
    gap: 10px;
    min-height: 56px;
    padding: 8px 12px;
    line-height: 1.2;
    text-align: left;
  }

  .slot[aria-expanded='true'] {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .dot {
    flex: none;
    width: 28px;
    height: 28px;
    border: 1px solid var(--muted);
    border-radius: 50%;
  }

  .dot.none {
    border-style: dashed;
  }

  .palette {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
    gap: 4px;
  }

  .swatch {
    height: 44px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 10px;
  }

  .swatch[aria-pressed='true'] {
    outline: 3px solid var(--text);
    outline-offset: -1px;
    box-shadow: inset 0 0 0 4px var(--surface);
  }
</style>
