<script lang="ts">
  import { engine } from "$lib/domains/engine/handler.svelte";

  let { disabled = false }: { disabled?: boolean } = $props();
</script>

{#if engine.publicRelayStatus}
  <span class="text-xs text-muted-foreground" role="status">{engine.publicRelayStatus}</span>
{:else if !engine.active && engine.publicCameraCount > 0}
  <label class="inline-flex items-center gap-2 text-xs text-foreground">
    <input
      type="checkbox"
      bind:checked={engine.publicEnabled}
      disabled={disabled || engine.busy || !engine.connected}
      class="size-4 accent-primary"
    />
    {engine.automaticBroadcast ? "Siaran publik" : "Siaran publik pilot"} ({engine.publicCameraCount} kamera)
  </label>
{/if}
