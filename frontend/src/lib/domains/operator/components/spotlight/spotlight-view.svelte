<script lang="ts">
  import { Minimize2 } from "@lucide/svelte";
  import { Button } from "$lib/components/ui/button";
  import NativePlayer from "$lib/domains/cameras/components/native-player.svelte";
  import GantanganLabel from "$lib/domains/cameras/components/gantangan-label.svelte";
  import AudioMeter from "$lib/components/shared/audio-meter.svelte";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import type { CameraSlot } from "$lib/domains/cameras/components/camera-slots";

  interface Props {
    stream: CameraSlot;
    onClose: () => void;
  }

  let { stream, onClose }: Props = $props();
</script>

<div class="flex h-full w-full flex-col gap-3 rounded-2xl border border-border bg-muted p-4">
  <div class="flex items-center justify-between">
    <div class="flex min-w-0 items-center gap-2">
      <GantanganLabel label={stream.label} class="text-base font-bold" />
    </div>
    <Button
      variant="outline"
      size="sm"
      onclick={onClose}
      class="h-8 shrink-0 text-xs"
    >
      <Minimize2 class="h-3.5 w-3.5" />
      <span>Kembali ke 24 Kamera</span>
    </Button>
  </div>

  <div class="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-muted grid place-items-center [container-type:size]">
    {#if engine.connected && stream.attached}
      <NativePlayer id={stream.id} visible={true} class="aspect-[4/5] w-[min(100%,80cqh)]" />
    {:else if stream.attached}
      <div class="flex h-full w-full items-center justify-center text-muted-foreground text-sm">
        Menghubungkan ke engine siaran kamera...
      </div>
    {/if}
  </div>

  <AudioMeter metric={engine.metrics[stream.id]} />
</div>
