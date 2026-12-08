<script lang="ts">
  import { onMount } from "svelte";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { all, api, message, type Row } from "$lib/shared/api";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { arenaSettingsEndpoint as endpoint, type ArenaSettings } from "$lib/domains/engine/arena-settings";

  type Network = { ip: string; name: string };

  let settings = $state<ArenaSettings | null>(null);
  let networks = $state<Network[]>([]);
  let savedServerIP = $state("");
  let tests = $state<Record<string, { pending?: boolean; ok?: boolean; text: string }>>({});
  let loading = $state(false);
  let saving = $state(false);
  let error = $state("");
  let notice = $state("");
  let arenas = $state<Row[]>([]);
  let arena = $state("");
  let pairingError = $state("");
  let loadingArenas = $state(false);
  let pairing = $state(false);
  let unpairTarget = $state<{ id: string; name: string } | null>(null);
  let pairingNotice = $state("");
  const pairedArenaName = $derived(
    arenas.find(({ id }) => String(id) === String(engine.pairing.arena_id))?.name ?? `arena ${engine.pairing.arena_id}`,
  );
  const validServerIP = $derived(networks.some(({ ip }) => ip === settings?.server_ip));
  const savedServerIPUnavailable = $derived(
    savedServerIP !== "" && !networks.some(({ ip }) => ip === savedServerIP),
  );

  async function loadArenas() {
    loadingArenas = true;
    pairingError = "";
    try {
      arenas = (await all("/arenas")).filter(({ is_active }) => is_active);
    } catch (failure) {
      pairingError = message(failure);
    } finally {
      loadingArenas = false;
    }
  }

  async function connectArena(event: SubmitEvent) {
    event.preventDefault();
    if (!arena || pairing || !engine.connected || engine.active || engine.pairing.paired) return;
    pairing = true;
    pairingError = "";
    pairingNotice = "";
    try {
      await api.pair(arena);
      await engine.refresh();
    } catch (failure) {
      pairingError = message(failure);
    } finally {
      pairing = false;
    }
  }

  async function disconnectArena() {
    if (!unpairTarget || pairing || engine.active || !engine.connected) return;
    const target = unpairTarget;
    pairing = true;
    pairingError = "";
    pairingNotice = "";
    try {
      await api.engine("DELETE", "/api/v1/desktop/cloud?engine_id=" + encodeURIComponent(target.id));
      unpairTarget = null;
      arena = "";
      await engine.refresh();
      pairingNotice = "Hubungan arena dilepas. Pilih arena untuk menghubungkan kembali.";
    } catch (failure) {
      pairingError = message(failure);
    } finally {
      pairing = false;
    }
  }

  async function load(clearNotice = true) {
    loading = true;
    error = "";
    if (clearNotice) notice = "";
    try {
      const bootstrap = await api.bootstrap();
      const next = await api.engine<ArenaSettings>("GET", endpoint);
      networks = Array.isArray(bootstrap.networks) ? bootstrap.networks : [];
      savedServerIP = next.server_ip;
      if (!networks.some(({ ip }) => ip === savedServerIP)) next.server_ip = "";
      next.judge_ips = Array.from({ length: 4 }, (_, index) => next.judge_ips[index] ?? "");
      settings = next;
    } catch (failure) {
      error = message(failure);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void loadArenas();
    void load();
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!settings || saving || loading || !validServerIP) return;
    saving = true;
    error = "";
    notice = "";
    try {
      await api.engine("POST", endpoint, {
        revision: settings.revision,
        server_ip: settings.server_ip,
        channels: $state.snapshot(settings.channels),
        recordings_dir: settings.recordings_dir,
        judge_ips: settings.judge_ips.map((ip) => ip.trim()).filter(Boolean),
        nvr_ip: settings.nvr_ip.trim(),
      });
      await load(false);
      notice = "Tersimpan. Mulai ulang Local App saat ronde dan rekaman sudah berhenti untuk menerapkan perubahan.";
    } catch (failure) {
      error = message(failure);
    } finally {
      saving = false;
    }
  }

  async function testNVR() {
    if (!settings?.nvr_ip.trim() || tests.nvr?.pending) return;
    tests.nvr = { pending: true, text: "Menghubungi NVR…" };
    try {
      await api.engine("POST", endpoint + "/test-nvr", { ip: settings.nvr_ip.trim() });
      tests.nvr = { ok: true, text: "Port RTSP 554 dapat dijangkau." };
    } catch (failure) {
      tests.nvr = { ok: false, text: message(failure) };
    }
  }

</script>

<section aria-label="Pengaturan Arena" class="mx-auto w-full max-w-6xl space-y-4">
  <section class="panel space-y-3" aria-labelledby="cloud-arena-heading">
    <h2 id="cloud-arena-heading" class="text-sm font-bold">Arena Cloud untuk siaran publik</h2>
    {#if engine.pairing.paired}
      <p class="text-sm" role="status">
        Terhubung ke {pairedArenaName}.
      </p>
      {#if unpairTarget}
        <p class="text-sm">Lepas hubungan dengan {unpairTarget.name}?</p>
        <div class="flex flex-wrap gap-2">
          <Button type="button" variant="destructive" disabled={pairing || engine.active || !engine.connected} onclick={disconnectArena}>
            {pairing ? "Melepas hubungan…" : "Ya, lepas hubungan"}
          </Button>
          <Button type="button" variant="outline" disabled={pairing} onclick={() => (unpairTarget = null)}>Batal</Button>
        </div>
      {:else}
        <Button type="button" variant="outline" disabled={pairing || engine.active || !engine.connected || !engine.pairing.engine_id} onclick={() => {
          pairingError = "";
          unpairTarget = { id: String(engine.pairing.engine_id), name: pairedArenaName };
        }}>Lepas hubungan</Button>
      {/if}
      {#if engine.active}
        <p class="text-xs text-muted-foreground">Tunggu sesi dan rekaman selesai untuk melepas hubungan.</p>
      {/if}
    {:else if !loadingArenas && !pairingError && !arenas.length}
      <p class="text-sm text-muted-foreground">Belum ada arena Cloud yang aktif.</p>
    {:else}
      <form class="space-y-3" onsubmit={connectArena}>
        <label class="field max-w-md">
          Arena
          <select class="rounded-md border border-border bg-background px-3 py-2 text-sm" bind:value={arena} required disabled={loadingArenas || pairing}>
            <option value="" disabled>{loadingArenas ? "Memuat arena…" : "Pilih arena Cloud"}</option>
            {#each arenas as option (option.id)}
              <option value={option.id}>{option.name}</option>
            {/each}
          </select>
        </label>
        <Button type="submit" disabled={!arena || pairing || !engine.connected || engine.active}>
          {pairing ? "Menghubungkan…" : "Hubungkan ke arena Cloud"}
        </Button>
        {#if engine.active}
          <p class="text-xs text-muted-foreground">Akhiri sesi lokal sebelum menghubungkan arena.</p>
        {:else if !engine.connected}
          <p class="text-xs text-muted-foreground">Sambungkan Desktop ke Local App untuk menghubungkan arena.</p>
        {/if}
      </form>
    {/if}
    {#if pairingError}
      <p class="error" role="alert">{pairingError}</p>
      {#if !engine.pairing.paired && !arenas.length}
        <Button variant="outline" onclick={loadArenas} disabled={loadingArenas}>Muat ulang arena</Button>
      {/if}
    {/if}
    {#if pairingNotice}<p class="notice" role="status">{pairingNotice}</p>{/if}
  </section>

  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if notice}<p class="notice" role="status">{notice}</p>{/if}
  {#if loading && !settings}<p role="status">Memuat pengaturan arena…</p>{/if}

  {#if settings}
    <form class="space-y-4" onsubmit={save}>
      <fieldset disabled={saving || loading} class="grid gap-4 xl:grid-cols-2">
        <section class="panel space-y-3">
          <h2 class="text-sm font-bold">Jaringan arena</h2>
          <label class="field">
            IP PC Operator / Server
            <select bind:value={settings.server_ip} required disabled={!networks.length} class="w-full rounded-md border border-border bg-background px-3 py-2 text-sm">
              <option value="">{networks.length ? "Pilih IP PC operator" : "Tidak ada IP LAN aktif"}</option>
              {#each networks as network (network.ip)}
                <option value={network.ip}>{network.ip} · {network.name}</option>
              {/each}
            </select>
            {#if savedServerIPUnavailable}
              <span class="text-xs text-muted-foreground">
                IP tersimpan {savedServerIP} sudah tidak tersedia di PC operator. Pilih IP adapter yang aktif.
              </span>
            {/if}
            {#if !networks.length}
              <span class="text-xs text-muted-foreground">Sambungkan PC operator ke LAN, lalu pilih Muat ulang.</span>
            {/if}
          </label>
          <div class="space-y-1">
            <span class="text-xs font-semibold">IP Router / Gateway</span>
            <p class="text-sm font-mono text-muted-foreground">{validServerIP && settings.server_ip === savedServerIP ? settings.gateway || "Tidak terdeteksi" : "Tersedia setelah IP operator disimpan"}</p>
            <p class="text-xs text-muted-foreground">Diambil dari pengaturan jaringan Windows untuk IP server yang tersimpan.</p>
          </div>
          <label class="field">
            IP NVR
            <div class="flex gap-2">
              <Input bind:value={settings.nvr_ip} placeholder="192.168.1.123" oninput={() => delete tests.nvr} />
              <Button type="button" variant="outline" onclick={testNVR} disabled={!settings.nvr_ip.trim() || tests.nvr?.pending}>Tes NVR</Button>
            </div>
          </label>
          {#if tests.nvr}<p role="status" class="text-xs {tests.nvr.ok === false ? 'text-destructive' : 'text-muted-foreground'}">{tests.nvr.text}</p>{/if}
        </section>

        <section class="panel space-y-3">
          <h2 class="text-sm font-bold">Akses PC Juri</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            {#each settings.judge_ips as _, index (index)}
              <label class="field">IP PC Juri {index + 1}
                <Input bind:value={settings.judge_ips[index]} placeholder={index === 0 ? "192.168.1.58" : "Opsional"} />
              </label>
            {/each}
          </div>
          <p class="text-xs text-muted-foreground">Isi hanya PC juri yang akan dipakai. IP ini memberi akses ke video dan status ronde melalui LAN.</p>
        </section>

      </fieldset>
      <fieldset class="panel space-y-3" disabled={saving || loading}>
        <legend class="text-sm font-bold">Penyimpanan Rekaman Asli</legend>
        <label class="field">
          Folder rekaman Local App
          <Input bind:value={settings.recordings_dir} placeholder={settings.effective_recordings_dir} />
        </label>
        <p class="text-xs text-muted-foreground">Folder aktif {settings.effective_recordings_dir}. Perubahan berlaku setelah Local App dimulai ulang.</p>
        <Button type="button" variant="outline" onclick={async () => {
          if (!settings) return;
          try {
            const path = await api.selectOriginalFolder(settings.recordings_dir || settings.effective_recordings_dir);
            if (path && settings) settings.recordings_dir = path;
          } catch (failure) {
            error = message(failure);
          }
        }}>Pilih Folder</Button>
      </fieldset>
      <div class="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving || loading || !validServerIP}>{saving ? "Menyimpan…" : "Simpan pengaturan arena"}</Button>
        <Button type="button" variant="outline" disabled={loading || saving} onclick={() => load()}>Muat ulang</Button>
      </div>
    </form>
  {:else if !loading}
    <Button type="button" variant="outline" onclick={() => load()}>Muat ulang</Button>
  {/if}
</section>
