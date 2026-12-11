<script lang="ts">
  import { onMount } from "svelte";
  import { api, message } from "$lib/shared/api";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { playerGeometry } from "./player-geometry";
  let {
    id,
    recording = false,
    visible = true,
    previewCrop,
    class: className = "",
  }: {
    id: string;
    recording?: boolean;
    visible?: boolean;
    previewCrop?: { x: number; y: number; panX:number; panY:number };
    class?: string;
  } = $props();
  let element: HTMLDivElement;
  let error = $state("");
  let busy = false;
  let pending = false;
  let disposed = false;
  let requestFrame = 0;
  let sync: () => void = () => {};
  const covered = $derived(engine.overlay || engine.preparationOverlay);
  const channel = $derived(engine.channels.find((item) => item.id === id));
  const cropX = $derived(previewCrop?.x ?? channel?.crop_x ?? 1);
  const cropY = $derived(previewCrop?.y ?? channel?.crop_y ?? 1);
  const panX = $derived(previewCrop?.panX ?? channel?.pan_x ?? 0);
  const panY = $derived(previewCrop?.panY ?? channel?.pan_y ?? 0);
  const portrait = $derived(!recording && id !== "arena-overview");
  const playerID = $derived(recording ? "recording-" + id : previewCrop ? "arena-preview:" + id : id);
  const status = $derived(engine.playerStatus[previewCrop ? playerID : id]);

  function update() {
    if (!element || disposed) return;
    if (busy) {
      pending = true;
      return;
    }
    const rect = playerGeometry(element, visible && !covered);
    busy = true;
    const activeID = playerID;
    (recording ? api.playRecording(id, rect) : portrait ? api.portraitPlayer(activeID, rect, cropX, cropY, panX, panY) : api.playerCrop(activeID, rect, cropX, cropY))
      .then(() => (error = ""))
      .catch((e) => (error = message(e)))
      .finally(() => {
        busy = false;
        if (disposed) {
          void api.stopPlayer(activeID);
        } else if (pending) {
          pending = false;
          sync();
        }
      });
  }
  onMount(() => {
    disposed = false;
    sync = () => {
      cancelAnimationFrame(requestFrame);
      requestFrame = requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(sync);
    resize.observe(element);
    window.addEventListener("resize", sync);
    window.addEventListener("scroll", sync, true);
    const timer = setInterval(sync, 3000);
    sync();
    return () => {
      disposed = true;
      clearInterval(timer);
      cancelAnimationFrame(requestFrame);
      resize.disconnect();
      window.removeEventListener("resize", sync);
      window.removeEventListener("scroll", sync, true);
      void api.stopPlayer(playerID);
    };
  });
  $effect(() => {
    visible;
    channel?.gantangan_number;
    cropX;
    cropY;
    panX;
    panY;
    covered;
    sync();
  });
</script>

<div
  bind:this={element}
  class="relative min-h-0 bg-muted text-center {className || (portrait ? 'aspect-[4/5] w-full' : 'aspect-video w-full')}"
>
  <div
    class="absolute inset-0 grid place-content-center gap-2 p-4 text-xs text-muted-foreground"
  >
    <span
      >{error ||
        status?.message ||
        status?.state ||
        "Menghubungkan RTSP…"}</span
    ><span class="font-mono text-[9px] text-muted-foreground"
      >NATIVE PLAYER · RTSP/TCP</span
    >
  </div>
</div>
