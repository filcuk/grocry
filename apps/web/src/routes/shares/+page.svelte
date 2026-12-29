<script lang="ts">
  import { onMount } from 'svelte';
  import type { Share } from '@grocry/shared';
  import { resolve } from '$app/paths';
  import {
    DURATIONS,
    ShareApi,
    dateRange,
    endOfDay,
    expiryAfter,
    knownShares,
  } from '#lib/shares.ts';
  import BottomBar from '#lib/ui/BottomBar.svelte';
  import Breadcrumb from '#lib/ui/Breadcrumb.svelte';
  import Dialog from '#lib/ui/Dialog.svelte';

  const api = new ShareApi(location.origin);
  const { min, max } = dateRange();
  const format = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const show = (date: string) => format.format(new Date(date));

  /** Null until loaded. */
  let shares = $state<Share[] | null>(null);
  let error = $state<string | null>(null);
  let busy = $state(false);
  /** Days from now, or null for the chosen date. */
  let days = $state<number | null>(7);
  let date = $state('');
  let copiedId = $state<string | null>(null);
  let deleting = $state<Share | null>(null);

  const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

  async function load() {
    error = null;
    try {
      shares = await api.list();
    } catch (err) {
      error = messageOf(err);
    }
  }
  onMount(load);

  // For the count on the list screen.
  $effect(() => {
    if (shares) knownShares.set(shares);
  });

  async function create(event: SubmitEvent) {
    event.preventDefault();
    const expiresAt = days === null ? endOfDay(date) : expiryAfter(days);
    if (!expiresAt || busy) return;
    busy = true;
    error = null;
    try {
      const share = await api.create(expiresAt);
      shares = [share, ...(shares ?? [])];
      await send(share);
    } catch (err) {
      error = messageOf(err);
    } finally {
      busy = false;
    }
  }

  /** Opens the device's share sheet, or copies the link where there is none. */
  async function send(share: Share) {
    const url = api.url(share);
    if ('share' in navigator) {
      try {
        await navigator.share({ title: 'Shared shopping list', url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Not allowed here, e.g. too long after the tap. Copy it instead.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      copiedId = share.id;
    } catch {
      error = "Couldn't copy the link. Open the list and copy its address.";
    }
  }

  async function remove(share: Share) {
    await api.delete(share.id);
    shares = shares?.filter((s) => s.id !== share.id) ?? null;
  }
</script>

<svelte:head><title>Shared lists · Grocry</title></svelte:head>

<main class="page">
  <Breadcrumb crumbs={[{ label: 'List', href: resolve('/') }, { label: 'Shared lists' }]} />

  <p class="help">
    Creates a new, empty list. Anyone with the link can add and tick off items, without a login.
    They can't see your own list.
  </p>

  <form onsubmit={create}>
    <fieldset>
      <legend>Delete it after</legend>
      {#each DURATIONS as duration (duration.days)}
        <label class="choice">
          <input type="radio" name="expiry" value={duration.days} bind:group={days} />
          {duration.label}
        </label>
      {/each}
      <label class="choice">
        <input type="radio" name="expiry" value={null} bind:group={days} />
        A date
      </label>
    </fieldset>
    {#if days === null}
      <label class="date">
        Last day
        <input type="date" {min} {max} required bind:value={date} />
      </label>
    {/if}
    <button class="btn primary" type="submit" disabled={busy}>Create and share</button>
  </form>

  {#if error}
    <p class="error" role="alert">{error}</p>
    {#if !shares}<button class="btn" type="button" onclick={load}>Try again</button>{/if}
  {/if}

  {#if shares && shares.length > 0}
    <h2>Active</h2>
    <ul>
      {#each shares as share (share.id)}
        <li>
          <p class="until">Until {show(share.expiresAt)}</p>
          <p class="created">Created {show(share.createdAt)}</p>
          <div class="buttons">
            <!-- In a new tab: it is a separate app below its own path. -->
            <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- not a route of this app -->
            <a class="btn" href={api.url(share)} target="_blank" rel="noopener">Open</a>
            <button class="btn" type="button" onclick={() => send(share)}>
              {copiedId === share.id ? 'Link copied' : 'Share link'}
            </button>
            <button class="btn danger" type="button" onclick={() => (deleting = share)}>
              Delete
            </button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</main>

{#if deleting}
  {const share = deleting}
  <Dialog
    title="Delete this shared list?"
    message="The link stops working and everything on the list is deleted for good."
    actions={[{ label: 'Delete', danger: true, run: () => remove(share) }]}
    onclose={() => (deleting = null)}
  />
{/if}

<BottomBar links={['done']} />

<style>
  .help {
    margin: 0 4px 16px;
    color: var(--muted);
  }

  form {
    display: grid;
    gap: 16px;
  }

  fieldset {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: 8px;
    padding: 0 4px;
    font-weight: 600;
  }

  .choice {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 52px;
    padding: 0 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    font-weight: 600;
    cursor: pointer;
  }

  .choice:has(:checked) {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .choice input {
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--accent);
  }

  .date {
    display: grid;
    gap: 6px;
    font-weight: 600;
  }

  .date input {
    min-height: 52px;
    padding: 0 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .error {
    color: var(--danger);
  }

  h2 {
    margin: 26px 4px 8px;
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

  li {
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
  }

  li p {
    margin: 0;
  }

  .until {
    font-weight: 600;
  }

  .created {
    font-size: 0.85rem;
    color: var(--muted);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }

  .buttons .btn {
    flex: 1 1 auto;
  }
</style>
