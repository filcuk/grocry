<script lang="ts">
  import { categories } from '@grocry/shared';
  import { suggestIcons } from '#lib/iconSuggest.ts';
  import ColorPicker from './ColorPicker.svelte';
  import IconPicker from './IconPicker.svelte';

  export interface ItemFormValue {
    title: string;
    hint: string;
    path: [string, string];
    /** Empty to use the category colour. */
    colors: string[];
    /** Icon code, empty for none; undefined leaves the default. */
    icon?: string | undefined;
  }

  let {
    initial,
    originalColors = [],
    autoIcon = false,
    submitLabel,
    onsubmit,
  }: {
    initial: ItemFormValue;
    /** Built-in colours, for seed items. */
    originalColors?: readonly string[];
    /** Pick a clearly matching icon from the name until the user chooses one. */
    autoIcon?: boolean;
    submitLabel: string;
    onsubmit: (value: ItemFormValue) => Promise<void>;
  } = $props();

  // Form fields start from `initial` and are edited locally.
  // svelte-ignore state_referenced_locally
  let title = $state(initial.title);
  // svelte-ignore state_referenced_locally
  let hint = $state(initial.hint);
  // svelte-ignore state_referenced_locally
  let categoryId = $state(initial.path[0]);
  // svelte-ignore state_referenced_locally
  let subcategoryId = $state(initial.path[1]);
  // svelte-ignore state_referenced_locally
  let colors = $state.raw(initial.colors);
  // svelte-ignore state_referenced_locally
  let chosenIcon = $state(initial.icon);
  const suggestions = $derived(suggestIcons(title));
  const icon = $derived(chosenIcon ?? (autoIcon ? suggestions.best : undefined));
  let error = $state<string | null>(null);
  let busy = $state(false);

  const category = $derived(categories.find((c) => c.id === categoryId) ?? categories[0]!);
  const subcategories = $derived(category.subcategories);

  function onCategoryChange() {
    if (!subcategories.some((s) => s.id === subcategoryId)) {
      subcategoryId = subcategories[0]?.id ?? '';
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    error = null;
    if (!title.trim()) {
      error = 'Give the item a name.';
      return;
    }
    busy = true;
    try {
      await onsubmit({
        title: title.trim(),
        hint: hint.trim(),
        path: [categoryId, subcategoryId],
        colors,
        icon,
      });
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    } finally {
      busy = false;
    }
  }
</script>

<form onsubmit={submit}>
  <label>
    <span>Name</span>
    <input bind:value={title} required maxlength="100" autocomplete="off" />
  </label>
  <label>
    <span>Hint <small>(optional)</small></span>
    <input
      bind:value={hint}
      maxlength="200"
      autocomplete="off"
      placeholder="e.g. Canned in tomato sauce"
    />
  </label>
  <label>
    <span>Category</span>
    <select bind:value={categoryId} onchange={onCategoryChange}>
      {#each categories as c (c.id)}
        <option value={c.id}>{c.title}</option>
      {/each}
    </select>
  </label>
  <label>
    <span>Subcategory</span>
    <select bind:value={subcategoryId}>
      {#each subcategories as s (s.id)}
        <option value={s.id}>{s.title}</option>
      {/each}
    </select>
  </label>
  <IconPicker {icon} suggested={suggestions.codes} onpick={(code) => (chosenIcon = code)} />
  <ColorPicker
    bind:colors
    fallback={category.color}
    original={originalColors}
    title={title.trim()}
    {icon}
  />
  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}
  <button class="btn primary" type="submit" disabled={busy}>{submitLabel}</button>
</form>

<style>
  form {
    display: grid;
    gap: 16px;
  }

  label {
    display: grid;
    gap: 6px;
    font-weight: 600;
  }

  small {
    font-weight: 400;
    color: var(--muted);
  }

  input,
  select {
    min-height: 52px;
    padding: 0 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    font-weight: 400;
  }

  .error {
    margin: 0;
    color: var(--danger);
  }
</style>
