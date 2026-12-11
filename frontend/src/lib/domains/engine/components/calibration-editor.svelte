<script lang="ts">
  import { Button } from "$lib/components/ui/button";
  import NativePlayer from "$lib/domains/cameras/components/native-player.svelte";
  import { api, message } from "$lib/shared/api";
  import { arenaSettingsEndpoint, type CropPercent } from "../arena-settings";
  import { original, portrait, position, zoomAt, type Size } from "../portrait";

  let {
    id,
    label,
    active,
    crop,
    saved,
    save,
    change,
  }: {
    id: string;
    label: string;
    active: boolean;
    crop: CropPercent;
    saved: CropPercent;
    save: () => void;
    change: (crop: CropPercent) => void;
  } = $props();
  let image = $state("");
  let loading = $state(false);
  let error = $state("");
  let size = $state<Size>({ width: 0, height: 0 });
  const frame = $derived(portrait(size, crop));
  const ready = $derived(active && !!size.width);
  let drag: { x: number; y: number; left: number; top: number; scale: number; pointer: number } | undefined;
  let requested = false;
  $effect(() => {
    if (active && !requested) {
      requested = true;
      void capture();
    }
  });

  async function capture() {
    if (loading) return;
    loading = true;
    error = "";
    try {
      const result = await api.engine<{ jpeg: string }>(
        "POST",
        arenaSettingsEndpoint + "/calibration-frame",
        { id },
      );
      const bitmap = new Image();
      bitmap.src = "data:image/jpeg;base64," + result.jpeg;
      await bitmap.decode();
      size = { width: bitmap.naturalWidth, height: bitmap.naturalHeight };
      image = bitmap.src;
    } catch (e) {
      error = message(e);
    } finally {
      loading = false;
    }
  }

  function zoom(value: number) {
    if (ready && Number.isFinite(value)) change(zoomAt(size, crop, value));
  }

  function move(event: PointerEvent & { currentTarget: HTMLButtonElement }) {
    if (!drag || drag.pointer !== event.pointerId || !ready) return;
    change(
      position(
        size,
        frame.units,
        drag.left + (event.clientX - drag.x) * drag.scale,
        drag.top + (event.clientY - drag.y) * drag.scale,
      ),
    );
  }

  function wheel(event: WheelEvent & { currentTarget: HTMLButtonElement }) {
    if (!ready) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (((event.clientX - rect.left) * size.width) / rect.width - frame.x) / frame.width;
    const y = (((event.clientY - rect.top) * size.height) / rect.height - frame.y) / frame.height;
    change(
      zoomAt(
        size,
        crop,
        frame.zoom * Math.exp(-event.deltaY * 0.0015),
        Math.min(1, Math.max(0, x)),
        Math.min(1, Math.max(0, y)),
      ),
    );
  }
</script>

<section class="space-y-3 border-t border-border pt-4" aria-label="Kalibrasi kamera">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h3 class="text-sm font-semibold">Kalibrasi {label} · 4:5</h3>
    <Button type="button" variant="outline" size="sm" disabled={loading || !active} onclick={capture}>
      {loading ? "Mengambil gambar…" : "Ambil ulang gambar"}
    </Button>
  </div>
  {#if active}
    <div class="grid items-start gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div class="min-w-0 space-y-3">
        <p class="text-xs text-muted-foreground">
          Gambar acuan · Geser bingkai ke sangkar. Gunakan roda mouse untuk memperbesar.
        </p>
        {#if ready}
          <button
            type="button"
            class="relative block w-full touch-none cursor-move select-none overflow-hidden rounded-md focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Posisikan bingkai sangkar dengan menyeret atau tombol panah"
            onwheel={wheel}
            onpointerdown={(event) => {
              if (event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const rect = event.currentTarget.getBoundingClientRect();
              const scale = size.width / rect.width;
              const x = (event.clientX - rect.left) * scale,
                y = (event.clientY - rect.top) * scale;
              const inside =
                x >= frame.x && x <= frame.x + frame.width && y >= frame.y && y <= frame.y + frame.height;
              drag = {
                x: event.clientX,
                y: event.clientY,
                left: inside ? frame.x : x - frame.width / 2,
                top: inside ? frame.y : y - frame.height / 2,
                scale,
                pointer: event.pointerId,
              };
              if (!inside) move(event);
            }}
            onpointermove={move}
            onlostpointercapture={() => (drag = undefined)}
            onkeydown={(event) => {
              const d = event.shiftKey ? 20 : 2;
              const dx = event.key === "ArrowLeft" ? -d : event.key === "ArrowRight" ? d : 0;
              const dy = event.key === "ArrowUp" ? -d : event.key === "ArrowDown" ? d : 0;
              if (dx || dy) {
                event.preventDefault();
                change(position(size, frame.units, frame.x + dx, frame.y + dy));
              }
            }}
          >
            <img
              src={image}
              alt="Bidang asli kamera"
              class="pointer-events-none block w-full"
              draggable="false"
            />
            <span
              class="pointer-events-none absolute border-2 border-amber-400 shadow-[0_0_0_9999px_rgb(0_0_0/0.6)]"
              style:left={(frame.x / size.width) * 100 + "%"}
              style:top={(frame.y / size.height) * 100 + "%"}
              style:width={(frame.width / size.width) * 100 + "%"}
              style:height={(frame.height / size.height) * 100 + "%"}
            ></span>
          </button>
        {:else}
          <div class="grid aspect-video place-items-center rounded-md bg-muted text-xs">
            {loading ? "Mengambil bidang asli…" : "Gambar acuan belum tersedia"}
          </div>
        {/if}
        {#if error}<p role="alert" class="text-xs text-destructive">{error}</p>{/if}
        <div class="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Perkecil"
            disabled={!ready || frame.zoom <= 1}
            onclick={() => zoom(frame.zoom / 1.15)}>−</Button
          >
          <input
            type="range"
            aria-label="Zoom"
            class="min-w-0 flex-1 accent-primary"
            min="1"
            max={Math.max(8, frame.zoom)}
            step="0.01"
            disabled={!ready}
            value={frame.zoom}
            oninput={(e) => zoom(e.currentTarget.valueAsNumber)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Perbesar"
            disabled={!ready || frame.units <= 1}
            onclick={() => zoom(frame.zoom * 1.15)}>+</Button
          >
          <input
            class="w-20 rounded border border-border bg-background p-1 text-sm"
            type="number"
            aria-label="Faktor zoom"
            min="1"
            max={frame.maxUnits}
            step="any"
            disabled={!ready}
            value={frame.zoom.toFixed(2)}
            onchange={(e) => zoom(e.currentTarget.valueAsNumber)}
          />×
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" disabled={!ready} onclick={save}>Simpan kalibrasi</Button>
          <Button type="button" variant="outline" size="sm" onclick={() => change({ ...original })}
            >Reset</Button
          >
          <Button type="button" variant="ghost" size="sm" onclick={() => change({ ...saved })}
            >Batalkan kalibrasi</Button
          >
          {#if ready}<span class="text-xs text-muted-foreground">{frame.width} × {frame.height} piksel</span
            >{/if}
        </div>
        {#if ready && frame.width < 576}<p class="text-xs text-amber-600">
            Area pilihan kecil. Gambar bisa terlihat pecah saat diperbesar.
          </p>{/if}
      </div>
      <div class="min-w-0 space-y-3">
        <p class="text-xs text-muted-foreground">Pratinjau langsung · 4:5</p>
        <NativePlayer
          {id}
          previewCrop={{
            x: crop.width_percent / 100,
            y: crop.height_percent / 100,
            panX: crop.pan_x ?? 0,
            panY: crop.pan_y ?? 0,
          }}
        />
      </div>
    </div>
    <p class="text-xs text-muted-foreground">
      Simpan kalibrasi hanya mengubah kamera ini. Jika ronde sedang berlangsung, bidang baru berlaku setelah
      ronde selesai. Rekaman asli tetap utuh.
    </p>
  {:else}
    <p class="text-xs text-muted-foreground">
      Simpan dan aktifkan sumber CCTV terlebih dahulu untuk mengatur bidang gambar.
    </p>
  {/if}
</section>
