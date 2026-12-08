<script lang="ts">
  import { onMount } from "svelte";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { all, api, message, type Row } from "$lib/shared/api";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { arenaCameraID, gantanganChannels } from "$lib/domains/cameras/components/camera-slots";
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
    try {
      await api.pair(arena);
      await engine.refresh();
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

  const availablePublicCameras = $derived((settings?.channels ?? []).filter((camera) =>
    camera.id !== arenaCameraID && camera.source.trim() &&
    !settings?.public_streams?.some((stream) => stream.channel_id === camera.id)
  ));

  const publicCameraSlots = $derived(gantanganChannels(settings?.channels ?? []));
  function publicCameraLabel(id: string) {
    const number = publicCameraSlots.findIndex((camera) => camera?.id === id) + 1;
    return number ? `G${String(number).padStart(2, "0")} · ${id}` : id;
  }

  function addPublicStream() {
    const camera = availablePublicCameras[0];
    if (!camera || !settings?.public_streams) return;
    settings.public_streams.push({
      channel_id: camera.id,
      host: "ingest-dev.megaallstararena.com:1936",
      username: `publisher_${camera.id}`,
      password: "",
      has_password: false,
    });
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
        ...$state.snapshot(settings),
        public_streams: settings.public_streams?.map(({ channel_id, host, username, password }) => ({
          channel_id, host: host.trim(), username: username.trim(), password,
        })),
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
        Terhubung ke {arenas.find(({ id }) => id === engine.pairing.arena_id)?.name ??
          `arena ${engine.pairing.arena_id}`}.
      </p>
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
      {#if pairingError}
        <p class="error" role="alert">{pairingError}</p>
        {#if !arenas.length}
          <Button variant="outline" onclick={loadArenas} disabled={loadingArenas}>Muat ulang arena</Button>
        {/if}
      {/if}
    {/if}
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
      <fieldset class="panel space-y-3" disabled={saving || loading}>
        <legend class="text-sm font-bold">Siaran publik ke web</legend>
        {#if settings.public_streams}
          <p class="text-xs text-muted-foreground">Pilih kamera yang akan tersedia untuk siaran publik. Gunakan akun publisher MediaMTX untuk kamera tersebut.</p>
          {#each settings.public_streams as stream, index (stream)}
            <div class="grid gap-2 border-b border-border pb-3 md:grid-cols-2 xl:grid-cols-[1fr_2fr_1.5fr_1.5fr_auto] xl:items-end">
              <label class="field">
                Kamera
                <select
                  value={stream.channel_id}
                  disabled={stream.has_password}
                  onchange={(event) => {
                    stream.channel_id = event.currentTarget.value;
                    stream.username = `publisher_${stream.channel_id}`;
                  }}
                  class="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
                >
                  <option value={stream.channel_id}>{publicCameraLabel(stream.channel_id)}</option>
                  {#each availablePublicCameras as camera (camera.id)}
                    <option value={camera.id}>{publicCameraLabel(camera.id)}</option>
                  {/each}
                </select>
              </label>
              <label class="field">
                Host ingest RTMPS
                <Input bind:value={stream.host} placeholder="ingest-dev.megaallstararena.com:1936" required spellcheck={false} />
              </label>
              <label class="field">
                Username publisher
                <Input bind:value={stream.username} required autocomplete="off" spellcheck={false} />
              </label>
              <label class="field">
                Password publisher
                <Input
                  type="password"
                  bind:value={stream.password}
                  required={!stream.has_password}
                  placeholder={stream.has_password ? "Kosongkan untuk mempertahankan" : "Masukkan password publisher"}
                  autocomplete="new-password"
                />
              </label>
              <Button type="button" variant="outline" onclick={() => settings?.public_streams?.splice(index, 1)}>
                Hapus
              </Button>
            </div>
          {/each}
          <Button type="button" variant="outline" disabled={availablePublicCameras.length === 0} onclick={addPublicStream}>
            Tambah kamera siaran
          </Button>
          <p class="text-xs text-muted-foreground">Simpan pengaturan, lalu mulai ulang Local App agar pilihan Siaran publik muncul sebelum sesi berikutnya.</p>
        {:else}
          <p class="text-xs text-muted-foreground">Perbarui Local App untuk mengatur siaran publik dari sini.</p>
        {/if}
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
