<script lang="ts">
  import { onDestroy } from 'svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { fade, fly } from 'svelte/transition';
  import { itemColors } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import { closeGap } from '#lib/closeGap.ts';
  import { getGrocry } from '#lib/data/index.ts';
  import { installPrompt } from '#lib/installPrompt.svelte.ts';
  import { itemIcon } from '#lib/itemIcons.ts';
  import { RecentChecks, UNDO_MS } from '#lib/recentChecks.ts';
  import { shareId } from '#lib/share.ts';
  import { ShareApi, countActive, knownShares } from '#lib/shares.ts';
  import { tint } from '#lib/tint.ts';
  import BottomBar from '#lib/ui/BottomBar.svelte';
  import ItemIcon from '#lib/ui/ItemIcon.svelte';
  import { groupedList } from '#lib/view.ts';

  const { state: appState, status, actions } = getGrocry();
  const recent = new RecentChecks(actions);
  const { held } = recent;
  onDestroy(() => recent.destroy());

  // Rows leave to the right, then the others close the gap (see `closeGap`).
  const duration = $derived(prefersReducedMotion.current ? 0 : 300);
  const slide = $derived({ x: '100%', duration });

  const groups = $derived(groupedList($appState, $held));
  // The link to shared lists (null) comes last, and moves up along with the groups.
  const sections = $derived(groups.length > 0 ? [...groups, null] : []);

  const shareCount = $derived(countActive($knownShares));
  $effect(() => {
    if (shareId || $status !== 'online') return;
    // Only a hint, so it stays as it was when this fails.
    new ShareApi(location.origin).list().then(knownShares.set, () => {});
  });

  const install = () =>
    installPrompt.install().catch((err: unknown) => console.warn('Failed to install', err));
</script>

<svelte:head><title>Shopping list · Grocry</title></svelte:head>

{#snippet sharesLink()}
  {#if !shareId}
    <a
      class="shares"
      href={resolve('/shares')}
      aria-label={shareCount > 0 ? `Shared lists (${shareCount} active)` : undefined}
    >
      <span class="label">Shared lists</span>
      {#if shareCount > 0}<span class="count">{shareCount}</span>{/if}
    </a>
  {/if}
{/snippet}

<main class="page" style="--undo-time: {UNDO_MS}ms">
  <h1 class="visually-hidden">Shopping list</h1>
  {#if groups.length === 0}
    <div class="empty" in:fade={{ delay: duration, duration }}>
      <p>Your list is empty.</p>
      <a class="btn primary" href={resolve('/add')}>Add items</a>
      {#if installPrompt.available && !installPrompt.bannerOpen}
        <button class="btn" type="button" onclick={install}>Install app</button>
      {/if}
      {@render sharesLink()}
    </div>
  {/if}
  <!-- Not in an else block: the last item would then vanish without its transition. -->
  {#each sections as group (group?.id ?? 'shares')}
    <section out:fly={slide} animate:closeGap={{ duration }}>
      {#if group}
        <h2>{group.title}</h2>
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
                <span class="tick" aria-hidden="true"><span class="mark">✓</span></span>
                <span class="text">
                  <span class="title"><span class="strike">{row.item.title}</span></span>
                  {#if row.item.hint}<span class="hint">{row.item.hint}</span>{/if}
                </span>
                <span class="undo" aria-hidden="true">Undo</span>
                <ItemIcon icon={itemIcon(row.item)} />
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        {@render sharesLink()}
      {/if}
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

  .shares {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    margin-top: 12px;
    padding: 0 18px;
    color: var(--muted);
    font-size: 0.9rem;
    font-weight: 600;
    text-decoration: none;
  }

  .label {
    text-decoration: underline;
  }

  .count {
    min-width: 24px;
    padding: 0 7px;
    border-radius: 12px;
    background: var(--accent);
    color: var(--accent-text);
    font-size: 0.8rem;
    line-height: 24px;
    text-align: center;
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

  /* Time left to undo: fills to the right, then the row leaves that way. Behind the
     row's content. This and the tick and strike below are transitions, so an undo
     runs them backwards from wherever they are. */
  .row::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    background: var(--accent);
    opacity: 0.15;
    transform: scaleX(0);
    transform-origin: left;
    transition: transform 300ms ease-out;
  }

  .checked::before {
    transform: scaleX(1);
    transition: transform var(--undo-time) linear;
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
    transition:
      background-color 200ms,
      border-color 200ms;
  }

  .checked .tick {
    background-color: var(--accent);
    border-color: var(--accent);
  }

  /* Drawn from left to right. */
  .mark {
    clip-path: inset(0 100% 0 0);
    transition: clip-path 250ms ease-out;
  }

  .checked .mark {
    clip-path: inset(0);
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

  /* A background rather than `line-through`, which can't be drawn gradually. On an
     inline element it runs on from one line of a long title to the next. */
  .strike {
    background: linear-gradient(currentColor, currentColor) 0 58% / 0 2px no-repeat;
    transition: background-size 300ms ease-out;
  }

  .checked .strike {
    background-size: 100% 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .row:not(.checked)::before,
    .tick,
    .mark,
    .strike,
    .undo {
      transition: none;
    }
  }

  /* Always takes up its space, so long titles don't wrap differently once checked. */
  .undo {
    font-weight: 600;
    color: var(--accent);
    opacity: 0;
    transition: opacity 200ms;
  }

  .checked .undo {
    opacity: 1;
  }

  .hint {
    font-size: 0.85rem;
    color: var(--muted);
  }
</style>
