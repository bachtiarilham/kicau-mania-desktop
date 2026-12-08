<script lang="ts">
  import GantanganCard from "./gantangan-card.svelte";
  import type { CameraSlot } from "$lib/domains/cameras/components/camera-slots";

  interface Props {
    streams: CameraSlot[];
    selectedFilter: "all" | "A" | "B" | "C" | "D";
    audibleId: string | null;
    onToggleAudio: (id: string) => void;
    onSpotlight: (id: string) => void;
  }

  let {
    streams,
    selectedFilter,
    audibleId,
    onToggleAudio,
    onSpotlight,
  }: Props = $props();
</script>

{#if selectedFilter === "all"}
  <div
    class="grid gap-2"
    style:grid-template-columns="repeat(auto-fill, minmax(240px, 1fr))"
  >
    {#each streams as stream (stream.id)}
      <GantanganCard
        {stream}
        isAudible={audibleId === stream.id}
        fitVertical={false}
        {onToggleAudio}
        {onSpotlight}
      />
    {/each}
  </div>
{:else}
  <div
    class="grid h-full w-full min-h-0 flex-1 gap-2"
    style:grid-template-columns="repeat(3, minmax(0, 1fr))"
    style:grid-template-rows="repeat(2, minmax(0, 1fr))"
  >
    {#each streams as stream (stream.id)}
      <GantanganCard
        {stream}
        isAudible={audibleId === stream.id}
        fitVertical={true}
        {onToggleAudio}
        {onSpotlight}
      />
    {/each}
  </div>
{/if}
