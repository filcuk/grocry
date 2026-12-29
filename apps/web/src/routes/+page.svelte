<script lang="ts">
  // Placeholder until the UI lands (step 7): shows that the data layer runs.
  import { DEFAULT_LIST_ID, listItems } from '@grocry/shared';
  import { getGrocry } from '#lib/data/index.ts';

  const { state: appState, status, pending } = getGrocry();
</script>

<p>
  {listItems($appState, DEFAULT_LIST_ID).length} items on the list · {$status} · {$pending} pending
</p>
