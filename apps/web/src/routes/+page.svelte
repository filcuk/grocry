<script lang="ts">
  import { onDestroy } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { fade, fly } from 'svelte/transition';
  import { itemColors } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { closeGap } from '#lib/closeGap.ts';
  import { getGrocry } from '#lib/data/index.ts';
  import { itemIcon } from '#lib/itemIcons.ts';
  import { RecentChecks, UNDO_MS } from '#lib/recentChecks.ts';
  import { tint } from '#lib/tint.ts';
  import BottomBar from '#lib/ui/BottomBar.svelte';
  import ItemIcon from '#lib/ui/ItemIcon.svelte';
  import { groupedList } from '#lib/view.ts';

  const { state: appState, actions } = getGrocry();
  const recent = new RecentChecks(actions);
  const { held } = recent;
  onDestroy(() => recent.destroy());

  // Rows leave to the right, then the others close the gap (see `closeGap`).
  const duration = $derived(prefersReducedMotion.current ? 0 : 300);
  const slide = $derived({ x: '100%', duration });

  const groups = $derived(groupedList($appState, $held));
</script>

<svelte:head><title>Shopping list · Grocry</title></svelte:head>

<main class="page" style="--undo-time: {UNDO_MS}ms">
  <h1 class="visually-hidden">Shopping list</h1>
  {#if groups.length === 0}
    <div class="empty" in:fade={{ delay: duration, duration }}>
      <p>Your list is empty.</p>
      <a class="btn primary" href={resolve('/add')}>Add items</a>
    </div>
  {/if}
  <!-- Not in an else block: the last item would then vanish without its transition. -->
  {#each groups as group (group.category?.id ?? 'other')}
    <section out:fly={slide} animate:closeGap={{ duration }}>
      <h2>{group.category?.title ?? 'Other'}</h2>
      <ul>
        {#each group.rows as row (row.itemId)}
          <li out:fly={slide} animate:closeGap={{ duration }}>
            <button
              type="button"
              class={['row', 'tinted', { checked: row.checked }]}
              style={tint(itemColors(row.item))}
              aria-label={row.checked
                ? `Undo: put ${row.item.title} back`
                : `Check off ${row.item.title}`}
              onclick={() => (row.checked ? recent.undo(row.itemId) : recent.check(row))}
            >
              <span class="tick" aria-hidden="true">{row.checked ? '✓' : ''}</span>
              <span class="text">
                <span class="title">{row.item.title}</span>
                {#if row.item.hint}<span class="hint">{row.item.hint}</span>{/if}
              </span>
              {#if row.checked}<span class="undo" aria-hidden="true">Undo</span>{/if}
              <ItemIcon icon={itemIcon(row.item)} />
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</main>

<BottomBar links={['completed', 'add']} />

<style>
  /* Rows slide out past the edge. They are positioned absolutely while leaving, so
     they are only clipped if the page is their containing block. */
  .page {
    position: relative;
    overflow-x: clip;
  }

  .empty {
    display: grid;
    justify-items: center;
    gap: 12px;
    margin-top: 25vh;
    color: var(--muted);
  }

  h2 {
    margin: 18px 4px 8px;
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }

  ul {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-height: var(--row);
    padding: 10px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    text-align: left;
  }

  .row:active {
    background: var(--border);
  }

  /* Time left to undo: fills to the right, then the row leaves that way. Behind the row's content. */
  .checked::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    background: var(--accent);
    opacity: 0.15;
    transform-origin: left;
    animation: fill var(--undo-time) linear forwards;
  }

  @keyframes fill {
    from {
      transform: scaleX(0);
    }
  }

  .tick {
    display: grid;
    place-items: center;
    flex: none;
    width: 28px;
    height: 28px;
    border: 2px solid var(--muted);
    border-radius: 50%;
    color: var(--accent-text);
    font-size: 0.9rem;
  }

  .row:active .tick,
  .checked .tick {
    background: var(--accent);
    border-color: var(--accent);
  }

  .text {
    display: grid;
    flex: 1;
    min-width: 0;
  }

  .title {
    font-weight: 600;
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }

  .checked .title {
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }

  .undo {
    font-weight: 600;
    color: var(--accent);
  }

  .hint {
    font-size: 0.85rem;
    color: var(--muted);
  }
</style>
