<script lang="ts">
  import { untrack } from "svelte";
  import { today } from "@internationalized/date";
  import { AlertCircle, Cloud, RefreshCw, Trophy, X } from "@lucide/svelte";
  import { Button } from "$lib/components/ui/button";
  import EventDatePicker from "./event-date-picker.svelte";
  import { roundStore } from "$lib/domains/rounds/handler.svelte";
  import { auth } from "$lib/domains/auth/handler.svelte";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { all, api, message, type Row } from "$lib/shared/api";

  let { open, onClose }: { open: boolean; onClose: () => void } = $props();
  let loading = $state(false);
  let error = $state("");
  let signInRequired = $state(false);
  let arenaId = $state("");
  let arenas = $state<Row[]>([]);
  let request = 0;
  const arenaName = $derived(arenas.find((arena) => String(arena.id) === arenaId)?.name || "");
  const pairedArenaId = $derived(engine.pairing.paired ? String(engine.pairing.arena_id ?? "") : "");
  let events = $state<Row[]>([]);
  let date = $state("");
  let eventId = $state("");

  const visibleEvents = $derived(date ? events.filter((event) => event.event_date?.slice(0, 10) === date) : []);
  const selectedEvent = $derived(visibleEvents.find((event) => event.id === eventId));

  $effect(() => {
    if (!open) return;
    untrack(() => void loadArenas());
    return () => { request++; };
  });

  function reportLoadError(cause: unknown) {
    const detail = message(cause);
    signInRequired = /sesi cloud tidak aktif|login ke cloud|authentication required/i.test(detail);
    error = signInRequired ? "Sesi cloud tidak aktif. Masuk kembali dengan akun cloud." : "Gagal memuat event: " + detail;
  }

  async function loadArenas() {
    const current = ++request;
    loading = true;
    error = "";
    signInRequired = false;
    events = [];
    try {
      const [catalog, profile] = await Promise.all([all("/arenas"), api.cloud<Row>("/auth/me")]);
      if (current !== request) return;
      const operatorArenas = new Set(
        (Array.isArray(profile.arena_roles) ? profile.arena_roles : [])
          .filter((role) => role.role === "OPERATOR_MEGA_APPS")
          .map((role) => String(role.arena_id)),
      );
      arenas = catalog.filter((arena) => arena.is_active !== false && operatorArenas.has(String(arena.id)));
      const available = new Set(arenas.map((arena) => String(arena.id)));
      const next = [auth.arenaId, pairedArenaId].find((id) => available.has(id)) || String(arenas[0]?.id ?? "");
      if (!next) {
        arenaId = "";
        eventId = "";
        error = "Akun ini belum memiliki penugasan operator di arena aktif.";
        return;
      }
      await loadEvents(next);
    } catch (cause) {
      if (current === request) reportLoadError(cause);
    } finally {
      if (current === request) loading = false;
    }
  }

  async function loadEvents(next: string) {
    const current = ++request;
    const previousEvent = arenaId === next ? eventId : "";
    arenaId = next;
    loading = true;
    error = "";
    signInRequired = false;
    events = [];
    eventId = "";
    try {
      const rows = await all("/arenas/" + encodeURIComponent(next) + "/events");
      if (current !== request) return;
      events = rows;
      const selected = rows.find((row) => row.id === (previousEvent || roundStore.eventId));
      date = selected?.event_date?.slice(0, 10) || date || today("Asia/Jakarta").toString();
      eventId = selected && selected.event_date?.slice(0, 10) === date ? selected.id : "";
    } catch (cause) {
      if (current === request) reportLoadError(cause);
    } finally {
      if (current === request) loading = false;
    }
  }

  function applyEvent() {
    if (loading || engine.active || roundStore.roundInProgress || !selectedEvent) return;
    auth.setArenaId(arenaId);
    roundStore.selectCloudEvent(selectedEvent.id, selectedEvent.title, selectedEvent.event_date?.slice(0, 10) || "", arenaName);
    onClose();
  }
</script>

{#if open}
  <div class="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-xs">
    <div role="dialog" aria-modal="true" aria-labelledby="cloud-event-title" class="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card text-foreground">
      <header class="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 id="cloud-event-title" class="flex items-center gap-2 text-base font-bold">
          <Cloud class="size-5 text-primary" /> Pilih Event Cloud
        </h2>
        <Button variant="ghost" size="icon-sm" onclick={onClose} aria-label="Tutup"><X class="size-4" /></Button>
      </header>
      <div class="space-y-4 p-5">
        {#if error}
          <div role="alert" class="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
            <AlertCircle class="size-4 shrink-0" />
            <span class="flex-1">{error}</span>
            {#if signInRequired}
              <Button size="sm" variant="outline" onclick={() => { onClose(); roundStore.clearCloudRound(); auth.logout(); }}>Masuk kembali</Button>
            {/if}
          </div>
        {/if}

        <div>
          <label for="cloud-event-arena" class="mb-1.5 block text-xs font-semibold">Arena</label>
          <select
            id="cloud-event-arena"
            value={arenaId}
            onchange={(event) => void loadEvents(event.currentTarget.value)}
            disabled={!arenas.length}
            class="w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm"
          >
            {#if !arenas.length}<option value="">{loading ? "Memuat arena…" : "Arena tidak tersedia"}</option>{/if}
            {#each arenas as arena (arena.id)}
              <option value={String(arena.id)}>{arena.name}</option>
            {/each}
          </select>
          {#if pairedArenaId && arenaId && pairedArenaId !== arenaId}
            <p class="mt-1 text-xs text-amber-600">Local App masih terhubung ke arena lain. Tayangan cloud mengikuti arena yang terhubung.</p>
          {/if}
        </div>

        <div>
          <p class="mb-1.5 text-xs font-semibold">Tanggal event</p>
          <EventDatePicker value={date} onChange={(value) => { date = value; eventId = ""; }} />
        </div>

        <div>
          <label for="cloud-event-select" class="mb-1.5 flex items-center gap-1.5 text-xs font-semibold"><Trophy class="size-4 text-primary" /> Event perlombaan</label>
          <select id="cloud-event-select" bind:value={eventId} disabled={loading || !visibleEvents.length} class="w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm">
            <option value="">{loading ? "Memuat event…" : !date ? "Pilih tanggal dulu" : !visibleEvents.length ? "Tidak ada event pada tanggal ini" : "Pilih event"}</option>
            {#each visibleEvents as event (event.id)}
              <option value={event.id}>{event.title}</option>
            {/each}
          </select>
        </div>

        {#if selectedEvent}
          <p class="text-xs text-muted-foreground">{selectedEvent.round_count ?? 0} ronde. Pilih ronde di Checklist &amp; Kontrol Ronde setelah event diterapkan.</p>
        {/if}
      </div>

      <footer class="flex flex-wrap justify-between gap-2 border-t border-border px-5 py-4">
        <Button variant="outline" size="sm" onclick={loadArenas} disabled={loading}>
          <RefreshCw class="size-3.5 {loading ? 'animate-spin' : ''}" /> Muat ulang
        </Button>
        <div class="flex items-center gap-2">
          <Button variant="ghost" size="sm" onclick={onClose}>Batal</Button>
          <Button size="sm" onclick={applyEvent} disabled={loading || !selectedEvent || engine.active || roundStore.roundInProgress}>
            Terapkan ke Arena &amp; Livestream
          </Button>
        </div>
      </footer>
    </div>
  </div>
{/if}
