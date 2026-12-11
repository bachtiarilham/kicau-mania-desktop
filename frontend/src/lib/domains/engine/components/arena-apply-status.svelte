<script lang="ts">
  import { untrack } from "svelte";
  import { api } from "$lib/shared/api";
  import { arenaSettingsEndpoint, type ArenaSettings } from "../arena-settings";

  let { settings, showFolder = false, onActive }: { settings: ArenaSettings; showFolder?: boolean; onActive?: () => void } = $props();
  let observed = $state<ArenaSettings>();
  const status = $derived(observed ?? settings);
  const labels = {
    ACTIVE: "Aktif",
    PENDING: "Menunggu aktivitas selesai",
    APPLYING: "Sedang menerapkan",
    FAILED: "Gagal diterapkan",
  };

  function waiting(state: ArenaSettings["apply_state"]) {
    return state === "PENDING" || state === "APPLYING";
  }

  $effect(() => {
    const initial = settings;
    observed = undefined;
    if (initial.apply_state === "ACTIVE") untrack(() => onActive?.());
    if (!waiting(initial.apply_state)) return;

    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const latest = await api.engine<ArenaSettings>("GET", arenaSettingsEndpoint);
        if (disposed) return;
        observed = latest;
        if (latest.apply_state === "ACTIVE") onActive?.();
        if (!waiting(latest.apply_state)) return;
      } catch {
        if (disposed) return;
      }
      timer = setTimeout(refresh, 1000);
    }
    timer = setTimeout(refresh, 1000);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  });
</script>

{#if status.apply_state}
  <p class="text-sm" role="status">{labels[status.apply_state]}</p>
  {#if status.apply_state === "FAILED" && status.apply_error}
    <p class="text-xs text-destructive" role="alert">{status.apply_error}</p>
  {/if}
{/if}
{#if showFolder}
  <p class="text-xs text-muted-foreground">Folder aktif {status.effective_recordings_dir}.</p>
{/if}
