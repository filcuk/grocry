<script lang="ts" module>
  export type BarLink = 'home' | 'completed' | 'add' | 'done';
</script>

<script lang="ts">
  import { DEFAULT_LIST_ID, completedItems } from '@grocry/shared';
  import { asset, resolve } from '$app/paths';
  import type { AssetPath } from '$app/types';
  import { getGrocry } from '#lib/data/index.ts';

  let {
    links,
    edit,
  }: {
    /** Shown in this order; the last one is highlighted as the main action. */
    links: readonly BarLink[];
    /** Adds an Edit toggle before the last link. */
    edit?: { active: boolean; toggle: () => void } | undefined;
  } = $props();

  const { state: appState } = getGrocry();
  const completedCount = $derived(completedItems($appState, DEFAULT_LIST_ID).length);

  // Icons are OpenMoji codes in `static/ui-icons/`.
  const targets = {
    home: { label: 'All categories', icon: '1F3E0', href: resolve('/add') },
    completed: { label: 'Completed', icon: '1F6D2', href: resolve('/completed') },
    add: { label: 'Add', icon: '2795', href: resolve('/add') },
    done: { label: 'Done', icon: '2714', href: resolve('/') },
  };
</script>

{#snippet face(icon: string, label: string | undefined)}
  <span
    class="icon"
    style="--icon: url('{asset(`ui-icons/${icon}.svg` as AssetPath)}')"
    aria-hidden="true"
  ></span>
  {#if label}<span class="label" aria-hidden="true">{label}</span>{/if}
{/snippet}

<nav class="bar" aria-label="Main">
  {#each links as link, i (link)}
    {const last = $derived(i === links.length - 1)}
    {const { label, icon, href } = $derived(targets[link])}
    {const count = $derived(link === 'completed' ? completedCount : 0)}
    {#if last && edit}
      <button
        class="btn"
        type="button"
        aria-label="Edit"
        title="Edit"
        aria-pressed={edit.active}
        onclick={edit.toggle}
      >
        {@render face('270F', 'Edit')}
      </button>
    {/if}
    <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved in `targets` -->
    <a
      class={['btn', { primary: last }]}
      {href}
      title={label}
      aria-label={count > 0 ? `${label} (${count})` : label}
    >
      {@render face(icon, link === 'home' ? undefined : label)}
      {#if count > 0}<span class="badge" aria-hidden="true">{count}</span>{/if}
    </a>
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  {/each}
</nav>

<style>
  .bar {
    position: fixed;
    right: max(16px, env(safe-area-inset-right));
    bottom: max(16px, env(safe-area-inset-bottom));
    display: flex;
    gap: 10px;
  }

  .btn {
    position: relative;
    gap: 6px;
    min-width: 64px;
    min-height: 64px;
    padding: 0 11px;
    font-size: 1.1rem;
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.25);
  }

  .btn[aria-pressed='true'] {
    background: var(--text);
    border-color: var(--text);
    color: var(--bg);
  }

  /* As in `ItemIcon`: the outline is a mask, so it takes the button's text colour. */
  .icon {
    flex: none;
    width: 40px;
    height: 40px;
    background: currentColor;
    mask: var(--icon) center / contain no-repeat;
    forced-color-adjust: none;
  }

  .label {
    display: none;
  }

  .badge {
    top: -8px;
    right: -6px;
  }

  @media (min-width: 480px) {
    .label {
      display: inline;
      margin-right: 6px;
    }
  }
</style>
