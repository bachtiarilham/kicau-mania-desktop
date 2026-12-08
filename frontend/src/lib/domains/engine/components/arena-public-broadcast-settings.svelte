<script lang="ts">
  import { onMount } from "svelte";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { api, message } from "$lib/shared/api";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { arenaCameraID, gantanganChannels } from "$lib/domains/cameras/components/camera-slots";
  import { arenaSettingsEndpoint as endpoint, type ArenaSettings } from "$lib/domains/engine/arena-settings";

  let { openGeneral }: { openGeneral: () => void } = $props();
  let settings = $state<ArenaSettings | null>(null);
  let loading = $state(false);
  let saving = $state(false);
  let error = $state("");
  let notice = $state("");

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

  onMount(() => { void load(); });

  async function load() {
    loading = true;
    error = "";
    notice = "";
    try {
      settings = await api.engine<ArenaSettings>("GET", endpoint);
    } catch (failure) {
      error = message(failure);
    } finally {
      loading = false;
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!settings?.public_streams || saving || loading) return;
    saving = true;
    error = "";
    notice = "";
    try {
      await api.engine("POST", endpoint, {
        revision: settings.revision,
        server_ip: settings.server_ip,
        judge_ips: $state.snapshot(settings.judge_ips),
        nvr_ip: settings.nvr_ip,
        channels: $state.snapshot(settings.channels),
        public_streams: settings.public_streams.map(({ channel_id, host, username, password }) => ({
          channel_id, host: host.trim(), username: username.trim(), password,
        })),
      });
      settings = null;
      await load();
      notice = error ? "Relay manual tersimpan. Muat ulang untuk melihat pengaturan terbaru." : "Relay manual tersimpan.";
    } catch (failure) {
      error = message(failure);
    } finally {
      saving = false;
    }
  }
</script>

<section aria-labelledby="public-broadcast-settings" class="mx-auto w-full max-w-6xl space-y-4">
  <section class="panel space-y-3">
    <h2 id="public-broadcast-settings" class="text-sm font-bold">Siaran Publik</h2>
    {#if engine.pairing.paired}
      <p class="text-sm" role="status">Local App terhubung ke arena Cloud.</p>
    {:else}
      <div class="flex flex-wrap items-center gap-2">
        <p class="text-sm">Hubungkan Local App ke arena Cloud dari tab Umum.</p>
        <Button type="button" variant="outline" size="sm" onclick={openGeneral}>Buka tab Umum</Button>
      </div>
    {/if}
    <ol class="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
      <li>Pastikan video kamera tampil di layar operator.</li>
      <li>Sebagai operator, aktifkan <strong>Siaran web</strong> di layar Live Streaming 24 Gantangan.</li>
      <li>Mulai ronde. Saat status <strong>Ronde live</strong> muncul, penonton bisa memilih arena di beranda web.</li>
    </ol>
    <p class="text-sm text-muted-foreground">Cloud memberikan akses publikasi otomatis untuk siaran web.</p>
  </section>

  <details class="panel">
    <summary class="cursor-pointer text-sm font-semibold">Pengaturan lanjutan · Relay RTMPS manual</summary>
    <div class="mt-3 space-y-3">
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      {#if notice}<p class="notice" role="status">{notice}</p>{/if}
      {#if loading}<p role="status">Memuat pengaturan relay…</p>{/if}
      {#if settings}
        <form class="space-y-3" onsubmit={save}>
          <fieldset class="space-y-3" disabled={saving || loading}>
            {#if settings.public_streams}
              <p class="text-xs text-muted-foreground">Gunakan relay manual jika administrator server memberi host ingest dan akun publisher MediaMTX untuk kamera tersebut. Password yang sudah tersimpan bisa dibiarkan kosong selama host dan username tetap sama.</p>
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
              <p class="text-xs text-muted-foreground">Simpan relay manual, lalu mulai ulang Local App setelah ronde dan rekaman selesai.</p>
            {:else}
              <p class="text-xs text-muted-foreground">Versi Local App ini belum mendukung pengaturan relay manual.</p>
            {/if}
          </fieldset>
          {#if settings.public_streams}
            <Button type="submit" disabled={loading || saving}>{saving ? "Menyimpan…" : "Simpan relay manual"}</Button>
          {/if}
        </form>
      {/if}
      <Button type="button" variant="outline" disabled={loading || saving} onclick={load}>Muat ulang</Button>
    </div>
  </details>
</section>
