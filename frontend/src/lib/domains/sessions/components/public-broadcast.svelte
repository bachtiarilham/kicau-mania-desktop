<script lang="ts">
  import { auth } from "$lib/domains/auth/handler.svelte";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { livestream } from "$lib/domains/livestream/handler.svelte";

  const labels = {
    OFF: "Offline",
    CONNECTING: "Menyiapkan siaran",
    ADS: "Jeda iklan",
    LIVE: "Ronde live",
    ERROR: "Gangguan siaran",
  };
  const paired = $derived(engine.pairing.paired && (!auth.arenaId || String(engine.pairing.arena_id) === auth.arenaId));
</script>

{#if auth.role === "operator"}
  <div class="flex flex-col gap-0.5">
    <label class="inline-flex items-center gap-2 text-xs font-medium">
      <input
        type="checkbox"
        role="switch"
        class="size-4 accent-primary"
        checked={livestream.status.enabled}
        disabled={livestream.toggling || (!livestream.status.enabled && (!engine.connected || !paired || !engine.channels.length))}
        onchange={async (event) => {
          const input = event.currentTarget;
          await livestream.toggle(input.checked);
          input.checked = livestream.status.enabled;
        }}
      />
      Siaran web
    </label>
    <span class="text-[11px] text-muted-foreground" role="status">
      {livestream.statusError ? "Status siaran bermasalah" : labels[livestream.status.state]}
    </span>
    {#if livestream.statusError}
      <span role="alert" class="text-[11px] text-destructive">{livestream.statusError}</span>
    {/if}
  </div>
{/if}
