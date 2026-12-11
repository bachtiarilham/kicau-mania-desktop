<script lang="ts">
  import { auth } from "$lib/domains/auth/handler.svelte";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { livestream } from "$lib/domains/livestream/handler.svelte";

  const labels = {
    OFF: "Offline",
    CONNECTING: "Menyiapkan siaran",
    ADS: "Di luar ronde",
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
        disabled={livestream.changingPrimary || livestream.toggling || (!livestream.status.enabled && (!engine.connected || !paired))}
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
    {#if livestream.status.enabled && livestream.status.primary?.type !== undefined && livestream.status.primary.type !== "OVERVIEW"}
      <button type="button" class="text-left text-xs font-medium text-primary underline"
        disabled={livestream.changingPrimary || !engine.connected}
        onclick={() => livestream.setPrimary("OVERVIEW")}>Kembali ke Overview</button>
      {#if livestream.primaryError}<span role="alert" class="text-xs text-destructive">{livestream.primaryError}</span>{/if}
    {/if}
    {#if livestream.statusError}
      <span role="alert" class="text-[11px] text-destructive">{livestream.statusError}</span>
    {/if}
  </div>
{/if}
