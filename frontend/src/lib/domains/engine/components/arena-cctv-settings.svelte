<script lang="ts">
  import ArenaApplyStatus from "./arena-apply-status.svelte";
  import { onMount } from "svelte";
  import NativePlayer from "$lib/domains/cameras/components/native-player.svelte";
  import { GripVertical } from "@lucide/svelte";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import CalibrationEditor from "./calibration-editor.svelte";
  import { arenaCameraID, gantanganChannels, gantanganLabel } from "$lib/domains/cameras/components/camera-slots";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import {
    arenaSettingsEndpoint as endpoint,
    type ArenaCamera,
    type ArenaSettings,
    type CropPercent,
  } from "$lib/domains/engine/arena-settings";
  import { api, message } from "$lib/shared/api";

  type Draft = Omit<ArenaCamera, "calibration"> & { zoom: CropPercent };
  type VideoTest = { pending?: boolean; ok?: boolean; text: string };

  const zones = ["A", "B", "C", "D"];
  const numbers = Array.from({ length: 24 }, (_, index) => index + 1);
  const slotLabel = (number: number) => gantanganLabel(number, slots[number - 1]?.display_name);
  const fullFrame: CropPercent = { width_percent: 100, height_percent: 100 };
  const blank = (id: string): Draft => ({ id, ip: "", source: "", zoom: { ...fullFrame } });
  const draft = ({ calibration, ...camera }: ArenaCamera): Draft => ({
    ...camera,
    zoom: { ...(calibration ?? fullFrame) },
  });

  let settings = $state<ArenaSettings | null>(null);
  let slots = $state<(Draft | undefined)[]>(Array(24));
  let overview = $state<Draft>(blank(arenaCameraID));
  let selected = $state<number>(0);
  let dragging = $state<number | null>(null);
  let dropTarget = $state<number | null>(null);
  let tests = $state<Record<string, VideoTest>>({});
  let loading = $state(false);
  let saving = $state(false);
  let error = $state("");
  let notice = $state("");
  let moveStatus = $state("");

  const camera = $derived(selected > 0 ? slots[selected - 1] : undefined);
  const overviewSaved = $derived(!!overview.source && settings?.channels.some((channel) => channel.id === arenaCameraID && channel.source === overview.source && channel.ip === overview.ip) && engine.channels.some(({ id }) => id === arenaCameraID));
  let previewOverview = $state(false);
  const selectedLabel = $derived(slotLabel(selected));
  const activeCamera = $derived(engine.channels.find(({ id }) => id === camera?.id));

  onMount(() => { void load(); });

  async function load() {
    loading = true;
    error = "";
    notice = "";
    moveStatus = "";
    try {
      const next = await api.engine<ArenaSettings>("GET", endpoint);
      slots = gantanganChannels(next.channels).map((channel) => channel && draft(channel));
      const arena = next.channels.find((channel) => channel.id === arenaCameraID);
      overview = arena ? draft(arena) : blank(arenaCameraID);
      tests = {};
      settings = next;
      if (selected > 0 && !slots[selected - 1]) selected = 0;
    } catch (failure) {
      error = message(failure);
    } finally {
      loading = false;
    }
  }

  function select(number: number) {
    if (number > 0 && !slots[number - 1]) {
      slots[number - 1] = blank("camera-" + crypto.randomUUID());
    }
    selected = number;
  }

  function move(from: number, to: number) {
    if (from === to) return;
    const source = slots[from - 1];
    if (!source?.source.trim()) return;
    const destination = slots[to - 1];
    const fromLabel = slotLabel(from);
    const toLabel = slotLabel(to);
    slots[to - 1] = source;
    slots[from - 1] = destination;
    selected = to;
    moveStatus = destination?.source.trim()
      ? fromLabel + " dan " + toLabel + " bertukar kamera."
      : "Kamera dipindahkan dari " + fromLabel + " ke " + toLabel + ".";
  }

  function startDrag(event: DragEvent, number: number) {
    if (!event.dataTransfer || !slots[number - 1]?.source.trim()) return;
    event.dataTransfer.setData("text/plain", slotLabel(number));
    event.dataTransfer.effectAllowed = "move";
    dragging = number;
  }

  function allowDrop(event: DragEvent, number: number) {
    if (dragging === null || dragging === number) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    dropTarget = number;
  }

  function endDrag() {
    dragging = null;
    dropTarget = null;
  }

  function drop(event: DragEvent, number: number) {
    if (dragging === null) return;
    event.preventDefault();
    move(dragging, number);
    endDrag();
  }

  function updateIP(target: Draft, ip: string) {
    if (target.ip === ip) return;
    if (ip && target.source) {
      try {
        const source = new URL(target.source);
        if (source.hostname === target.ip) {
          source.hostname = ip;
          source.username = "";
          source.password = "";
          target.source = source.toString();
        }
      } catch {}
    }
    target.ip = ip;
    delete tests[target.id];
  }

  async function testCamera(target: Draft) {
    if (tests[target.id]?.pending || !target.source.trim()) return;
    tests[target.id] = { pending: true, text: "Memeriksa video…" };
    const pending = tests[target.id];
    try {
      const result = await api.engine("POST", endpoint + "/test-camera", {
        id: target.id, ip: target.ip.trim(), source: target.source.trim(),
      });
      const source = result?.via === "mediamtx" ? "MediaMTX" : result?.via === "direct" ? "Sumber RTSP" : "";
      const resolution = result?.width && result?.height ? `${result.width} × ${result.height}` : "";
      if (tests[target.id] === pending) {
        tests[target.id] = { ok: true, text: [result?.video_codec?.toUpperCase() || "Video tersedia", resolution, source].filter(Boolean).join(" · ") };
      }
    } catch (failure) {
      if (tests[target.id] === pending) tests[target.id] = { ok: false, text: message(failure) };
    }
  }

  function validPercent(value: number | undefined): value is number {
    return value !== undefined && value / 100 > 0 && value <= 100;
  }

  function validatedCalibration(target: Draft, number: number): CropPercent {
    const { width_percent, height_percent } = target.zoom;
    if (!validPercent(width_percent) || !validPercent(height_percent)) {
      selected = number;
      throw new Error(`${slotLabel(number)}: isi lebar dan tinggi dengan angka lebih dari 0 sampai 100%.`);
    }
    return { ...target.zoom };
  }

  async function saveCalibration(target: Draft) {
    if (!settings || loading || saving) return;
    const channel = settings.channels.find((item) => item.id === target.id);
    if (!channel || channel.source !== target.source || channel.ip !== target.ip) {
      error = "Simpan perubahan sumber CCTV terlebih dahulu.";
      return;
    }
    saving = true;
    error = "";
    notice = "";
    try {
      const calibration = validatedCalibration(target, selected);
      const channels = $state.snapshot(settings.channels).map((item) =>
        item.id === target.id ? { ...item, calibration } : item
      );
      await api.engine("POST", endpoint, {
        revision: settings.revision, server_ip: settings.server_ip,
        judge_ips: $state.snapshot(settings.judge_ips), nvr_ip: settings.nvr_ip, channels,
      });
      settings = await api.engine<ArenaSettings>("GET", endpoint);
      notice = settings.apply_state === "PENDING" ? "Kalibrasi tersimpan dan menunggu penerapan." : "Kalibrasi tersimpan.";
    } catch (failure) {
      error = message(failure);
    } finally {
      saving = false;
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!settings || loading || saving) return;
    saving = true;
    error = "";
    notice = "";
    try {
      const channels: ArenaCamera[] = [];
      for (const [index, target] of slots.entries()) {
        if (!target?.source.trim()) {
          if (target?.display_name?.trim() && !settings.channels.some((item) => item.id === target.id)) {
            selected = index + 1;
            throw new Error("Isi URL RTSP untuk menyimpan nama gantangan.");
          }
          continue;
        }
        const number = index + 1;
        channels.push({
          id: target.id, ip: target.ip.trim(), source: target.source.trim(),
          display_name: target.display_name?.trim() ?? "",
          gantangan_number: number, calibration: validatedCalibration(target, number),
        });
      }
      if (overview.source.trim()) {
        channels.push({ id: overview.id, ip: overview.ip.trim(), source: overview.source.trim() });
      }
      if (settings.public_streams?.some((stream) => !channels.some((item) => item.id === stream.channel_id))) {
        throw new Error("Hapus relay manual kamera di Pengaturan Arena → Siaran Publik sebelum mengosongkan URL RTSP-nya.");
      }
      await api.engine("POST", endpoint, {
        revision: settings.revision,
        server_ip: settings.server_ip,
        judge_ips: $state.snapshot(settings.judge_ips),
        nvr_ip: settings.nvr_ip,
        channels,
      });
      await load();
      if (!error) {
        notice = "CCTV arena tersimpan.";
      } else {
        notice = "CCTV arena tersimpan. Muat ulang untuk mengambil konfigurasi terbaru.";
      }
    } catch (failure) {
      error = message(failure);
    } finally {
      saving = false;
    }
  }
</script>

<section aria-labelledby="arena-cctv-title" class="mx-auto w-full max-w-6xl space-y-4">
  <h2 id="arena-cctv-title" class="text-lg font-bold">CCTV Arena</h2>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if notice}<p class="notice" role="status">{notice}</p>{/if}
  {#if loading && !settings}<p role="status">Memuat CCTV arena…</p>{/if}

  {#if settings}
    <ArenaApplyStatus {settings} onActive={() => void engine.refresh()} />
    <form class="space-y-4" onsubmit={save} novalidate>
      <fieldset disabled={loading || saving} class="space-y-4">
        <section class="panel space-y-3" aria-labelledby="overview-heading">
          <h3 id="overview-heading" class="text-sm font-bold">CCTV Overview Arena</h3>
          <p class="text-sm text-muted-foreground">Kamera ini menjadi tayangan utama yang dapat ditonton publik saat Siaran web aktif, termasuk ketika video operator sedang diputar.</p>
          <div class="grid gap-3 sm:grid-cols-[minmax(8rem,1fr)_minmax(0,3fr)_auto] sm:items-end">
            <label class="field">
              IP kamera
              <Input value={overview.ip} placeholder="IP kamera" class="font-mono" oninput={(event) => updateIP(overview, event.currentTarget.value)} />
            </label>
            <label class="field">
              URL RTSP
              <Input bind:value={overview.source} placeholder="rtsp://alamat:554/path" autocomplete="off" spellcheck={false}
                class="font-mono" oninput={() => delete tests[arenaCameraID]} />
            </label>
            <Button type="button" variant="outline" disabled={!overview.source.trim() || tests[arenaCameraID]?.pending}
              onclick={() => testCamera(overview)}>Tes Video</Button>
          </div>
          {#if tests[arenaCameraID]}
            <p role="status" class="text-xs {tests[arenaCameraID].ok === false ? 'text-destructive' : 'text-muted-foreground'}">{tests[arenaCameraID].text}</p>
          {/if}
          {#if overviewSaved}
            <Button type="button" variant="outline" aria-expanded={previewOverview}
              onclick={() => (previewOverview = !previewOverview)}>{previewOverview ? "Tutup pratinjau" : "Pratinjau Overview"}</Button>
            {#if previewOverview}
              <NativePlayer id={arenaCameraID} previewCrop={{ x: 1, y: 1, panX: 0, panY: 0 }} class="aspect-video w-full max-w-2xl" />
            {/if}
          {/if}
        </section>
        <section class="panel space-y-3" aria-label="Denah gantangan">
          <p class="text-sm text-muted-foreground">Klik gantangan untuk mengatur kamera. Seret kamera ke gantangan lain untuk memindahkannya.</p>
          <div class="overflow-x-auto">
            <div class="grid min-w-[36rem] grid-cols-2 gap-0.5 overflow-hidden rounded-lg border border-border bg-border">
              {#each zones as zone, index (zone)}
                <section aria-label={`Zona ${zone}`} class="space-y-2 bg-card p-3">
                  <h3 class="text-sm font-semibold">Zona {zone}</h3>
                  <div class="grid grid-cols-3 gap-2">
                    {#each numbers.slice(index * 6, (index + 1) * 6) as number (number)}
                      {@const assigned = slots[number - 1]}
                      {@const attached = !!assigned?.source.trim()}
                      <button
                        type="button"
                        draggable={attached}
                        aria-pressed={selected === number}
                        onclick={() => select(number)}
                        ondragstart={(event) => startDrag(event, number)}
                        ondragover={(event) => allowDrop(event, number)}
                        ondragleave={(event) => {
                          if (dropTarget === number && (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))) {
                            dropTarget = null;
                          }
                        }}
                        ondrop={(event) => drop(event, number)}
                        ondragend={endDrag}
                        class="flex min-w-0 flex-col gap-1 rounded-md border border-border bg-background px-2 py-2 text-left text-xs hover:bg-muted aria-pressed:border-primary {attached ? 'cursor-grab' : ''} {dropTarget === number ? 'ring-2 ring-primary' : ''}"
                      >
                        <span class="flex w-full items-center justify-between gap-1 font-semibold">
                          <span class="truncate" title={slotLabel(number)}>{slotLabel(number)}</span>
                          {#if attached}<GripVertical class="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />{/if}
                        </span>
                        <span class="w-full truncate text-[11px] text-muted-foreground">{attached ? assigned?.ip || "CCTV terpasang" : "Kosong"}</span>
                      </button>
                    {/each}
                  </div>
                </section>
              {/each}
            </div>
          </div>
          <p class="sr-only" role="status">{moveStatus}</p>
        </section>

        {#if camera}
          {@const current = camera}
          <section class="panel space-y-4" aria-labelledby="camera-form-heading">
            <div class="flex flex-wrap items-end justify-between gap-3">
              <h3 id="camera-form-heading" class="break-all text-sm font-bold">{selectedLabel}</h3>
              {#if selected && current.source.trim()}
                <label class="field">
                  Pindah ke gantangan
                  <select
                    class="h-9 rounded-md border border-border bg-background px-2 text-sm"
                    onchange={(event) => {
                      const destination = Number(event.currentTarget.value);
                      if (destination) move(selected, destination);
                      event.currentTarget.selectedIndex = 0;
                    }}
                  >
                    <option value="">Pilih gantangan</option>
                    {#each numbers.filter((number) => number !== selected) as number (number)}
                      <option value={number}>{slotLabel(number)}{slots[number - 1]?.source.trim() ? " · Tukar kamera" : ""}</option>
                    {/each}
                  </select>
                </label>
              {/if}
            </div>
            {#if selected}
              <label class="field">
                Nama Gantangan
                <Input
                  placeholder={gantanganLabel(selected)}
                  value={current.display_name ?? ""}
                  oninput={(event) => {
                    const input = event.currentTarget;
                    input.value = Array.from(input.value).slice(0, 50).join("");
                    current.display_name = input.value;
                  }}
                />
                <span class="text-xs font-normal text-muted-foreground">Maksimal 50 karakter. Kosongkan untuk memakai {gantanganLabel(selected)}. Nama ini tampil di siaran publik.</span>
              </label>
            {/if}
            <div class="grid gap-3 sm:grid-cols-[minmax(8rem,1fr)_minmax(0,3fr)_auto] sm:items-end">
              <label class="field">
                IP kamera
                <Input value={current.ip} placeholder="IP kamera" class="font-mono" oninput={(event) => updateIP(current, event.currentTarget.value)} />
              </label>
              <label class="field">
                URL RTSP
                <Input
                  bind:value={current.source}
                  placeholder="rtsp://alamat:554/path"
                  autocomplete="off"
                  spellcheck={false}
                  class="font-mono"
                  oninput={() => delete tests[current.id]}
                />
              </label>
              <Button type="button" variant="outline" disabled={!current.source.trim() || tests[current.id]?.pending} onclick={() => testCamera(current)}>Tes Video</Button>
            </div>
            {#if tests[current.id]}
              <p role="status" class="text-xs {tests[current.id].ok === false ? 'text-destructive' : 'text-muted-foreground'}">{tests[current.id].text}</p>
            {/if}
            <p class="text-xs text-muted-foreground">Kosongkan URL RTSP untuk melepas kamera.</p>
            {#if selected}
              {#key current.id}
                <CalibrationEditor id={current.id} label={selectedLabel}
                  active={!!activeCamera && !!current.source.trim() && settings.channels.some((item)=>item.id===current.id && item.source===current.source && item.ip===current.ip)}
                  save={()=>saveCalibration(current)}
                  crop={current.zoom}
                  saved={settings.channels.find((item)=>item.id===current.id)?.calibration ?? fullFrame}
                  change={(value) => (current.zoom = value)} />
              {/key}
            {/if}
          </section>
        {/if}
      </fieldset>
      <div class="flex flex-wrap gap-2">
        <Button type="submit" disabled={loading || saving}>{saving ? "Menyimpan…" : "Simpan CCTV arena"}</Button>
        <Button type="button" variant="outline" onclick={load} disabled={loading || saving}>Muat ulang</Button>
      </div>
    </form>
  {:else if !loading}
    <Button type="button" variant="outline" onclick={load}>Muat ulang</Button>
  {/if}
</section>
