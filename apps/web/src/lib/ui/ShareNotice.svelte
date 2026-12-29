<script lang="ts">
  import { page } from '$app/state';
  import { getGrocry } from '#lib/data/index.ts';

  const expiresAt = getGrocry().share?.expiresAt;
  const format = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
</script>

{#if $expiresAt && page.route.id === '/'}
  <p>Shared list, available until {format.format(new Date($expiresAt))}</p>
{/if}

<style>
  p {
    margin: 10px 12px 0;
    color: var(--muted);
    font-size: 0.85rem;
    text-align: center;
  }
</style>
