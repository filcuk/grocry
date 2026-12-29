<script lang="ts">
  export interface Crumb {
    label: string;
    href?: string;
  }

  let { crumbs }: { crumbs: Crumb[] } = $props();
</script>

<nav aria-label="Breadcrumb">
  <ol>
    {#each crumbs as crumb, i (i)}
      <li>
        {#if crumb.href && i < crumbs.length - 1}
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- hrefs are resolved by callers -->
          <a href={crumb.href}>{crumb.label}</a>
        {:else}
          <span aria-current="page">{crumb.label}</span>
        {/if}
      </li>
    {/each}
  </ol>
</nav>

<style>
  /* Catalogue contents pass behind it (see `stage.ts`); the shadow covers the page padding. */
  nav {
    position: relative;
    z-index: 1;
    margin-bottom: 6px;
    padding: 4px 0 8px;
    background: var(--bg);
    box-shadow: 0 -12px var(--bg);
  }

  ol {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 1.05rem;
  }

  li:not(:last-child)::after {
    content: '›';
    margin-left: 6px;
    color: var(--muted);
  }

  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 6px;
    border-radius: 8px;
    font-weight: 600;
    text-decoration: none;
    color: var(--accent);
  }

  span {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 6px;
    font-weight: 700;
  }
</style>
