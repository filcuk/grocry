<script lang="ts" module>
  export interface DialogAction {
    label: string;
    danger?: boolean;
    /** The dialog closes when this resolves, and shows the message if it rejects. */
    run: () => Promise<unknown>;
  }
</script>

<script lang="ts">
  let {
    title,
    message,
    actions,
    onclose,
  }: {
    title: string;
    message?: string;
    /** Offered next to Cancel, which is always there. */
    actions: readonly DialogAction[];
    /** Called however the dialog closes; the parent should then remove it. */
    onclose: () => void;
  } = $props();

  const id = $props.id();
  let dialog: HTMLDialogElement;
  let error = $state<string | null>(null);
  let busy = $state(false);

  // Open as soon as it is rendered. `showModal` traps focus and handles Escape.
  $effect(() => dialog.showModal());

  async function run(action: DialogAction) {
    error = null;
    busy = true;
    try {
      await action.run();
      onclose();
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    } finally {
      busy = false;
    }
  }
</script>

<dialog
  bind:this={dialog}
  closedby="any"
  aria-labelledby="{id}-title"
  aria-describedby={message ? `${id}-message` : undefined}
  {onclose}
>
  <h2 id="{id}-title">{title}</h2>
  {#if message}<p id="{id}-message">{message}</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <div class="buttons">
    <!-- First, so it gets the initial focus. -->
    <button class="btn" type="button" onclick={() => dialog.close()}>Cancel</button>
    {#each actions as action (action.label)}
      <button
        class={['btn', action.danger ? 'danger' : 'primary']}
        type="button"
        disabled={busy}
        onclick={() => run(action)}
      >
        {action.label}
      </button>
    {/each}
  </div>
</dialog>

<style>
  dialog {
    width: min(420px, calc(100vw - 32px));
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.3);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.45);
  }

  h2 {
    margin: 0;
    font-size: 1.15rem;
    overflow-wrap: anywhere;
  }

  p {
    margin: 8px 0 0;
    color: var(--muted);
  }

  .error {
    color: var(--danger);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 20px;
  }

  .btn {
    flex: 1 1 auto;
  }
</style>
