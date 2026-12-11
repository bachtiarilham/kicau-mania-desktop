<script lang="ts">
  import {
    Play,
    Square,
    RotateCcw,
    Trophy,
    Cloud,
    CheckCircle2,
  } from "@lucide/svelte";
  import { Button } from "$lib/components/ui/button";
  import * as Dialog from "$lib/components/ui/alert-dialog";
  import { roundStore } from "$lib/domains/rounds/handler.svelte";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import PublicBroadcast from "$lib/domains/sessions/components/public-broadcast.svelte";

  interface Props {
    selectingRound?: boolean;
    onOpenCloudModal: () => void;
    onStopRound: () => void;
  }

  let {
    selectingRound = false,
    onOpenCloudModal,
    onStopRound,
  }: Props = $props();

  let confirmStop = $state(false);

  function requestStop() {
    if (roundStore.state === "RUNNING") {
      confirmStop = true;
    } else {
      onStopRound();
    }
  }

  $effect(() => {
    if (roundStore.state !== "RUNNING" || roundStore.timeUpDialog) confirmStop = false;
  });
</script>

<section class="shrink-0 border-b border-border bg-card px-3 py-2 sm:px-4">
  <div class="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
    <!-- Left: Event, Sesi, & Schedule Meta -->
    <div class="flex flex-wrap items-center gap-2.5">
      <div class="flex items-center gap-2 rounded-xl border border-border bg-muted px-2.5 py-1.5 shadow-sm">
        <div class="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-black shadow-md shadow-amber-500/20">
          <Trophy class="h-4 w-4" />
        </div>
        <div>
          <div class="text-[9px] font-bold tracking-widest text-amber-400 uppercase">
            Nama Event
          </div>
          <div class="text-xs font-extrabold tracking-tight text-foreground">
            {roundStore.eventName || "Belum ada event"}
          </div>
        </div>
      </div>

      <Button
        size="sm"
        onclick={onOpenCloudModal}
        class="h-7 gap-1.5 bg-primary/20 text-primary border border-primary/40 text-xs font-bold hover:bg-primary/30"
        title="Tarik event & jadwal ronde dari database cloud"
      >
        <Cloud class="h-3 w-3" />
        <span>Pilih Event Cloud</span>
      </Button>

      {#if roundStore.roundId}
        <span
          class="hidden sm:inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full"
          title="Sesi aktif tersinkron dengan cloud database"
        >
          <CheckCircle2 class="h-2.5 w-2.5" />
          <span>Cloud Sync</span>
        </span>
      {/if}

    </div>

    <!-- Center & Right: Tactical Big START / STOP Buttons & Giant Timer -->
    <div class="flex flex-wrap items-center gap-3">
      <!-- Giant Synchronized Countdown Timer (Dual Reading: 10m Round & 120s Rotation) -->
      <div
        class="flex items-center gap-2.5 rounded-xl border px-3 py-1 shadow-inner transition-all {roundStore.state === 'RUNNING' ? 'border-emerald-500/50 bg-emerald-500/15' : roundStore.roundRemainingSeconds === 0 ? 'border-red-500/80 bg-red-500/15 animate-pulse' : 'border-border bg-muted'}"
      >
        <div class="flex flex-col items-center">
          <span class="text-[8px] font-bold tracking-widest text-muted-foreground uppercase">
            Sisa waktu ronde
          </span>
          <div class="flex items-baseline gap-1.5 font-mono">
            <span
              class="text-2xl font-black tracking-tight {roundStore.state === 'RUNNING' ? 'text-emerald-400' : roundStore.roundRemainingSeconds === 0 ? 'text-red-400' : 'text-foreground'}"
            >
              {Math.floor(roundStore.roundRemainingSeconds / 60)}:{String(roundStore.roundRemainingSeconds % 60).padStart(2, "0")}
            </span>
            <span class="text-xs font-bold text-amber-400">
              {roundStore.intervalLabel} · {roundStore.rotationRemainingSeconds}s
            </span>
          </div>
        </div>

        <button
          type="button"
          onclick={() => roundStore.resetRound()}
          disabled={roundStore.busy || !roundStore.roundId || roundStore.roundInProgress}
          class="flex h-6 w-6 items-center justify-center rounded-lg bg-accent text-muted-foreground transition hover:bg-accent hover:text-foreground"
          title="Reset timer ke awal ronde"
        >
          <RotateCcw class="h-3 w-3" />
        </button>
      </div>

      <PublicBroadcast />

      <!-- Modern Tactile START & STOP Buttons -->
      <div class="flex items-center gap-2">
        <button
          type="button"
          disabled={selectingRound || roundStore.busy || engine.active || !roundStore.roundId || roundStore.roundInProgress || roundStore.closed}
          onclick={() => roundStore.startRound()}
          class="group relative flex h-10 items-center gap-2 rounded-full px-5 text-xs font-black tracking-wider text-white uppercase shadow-lg transition-shadow duration-200 disabled:opacity-40 disabled:cursor-not-allowed {roundStore.state === 'RUNNING' ? 'bg-emerald-600/60 shadow-emerald-600/20' : 'bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 active:shadow-none shadow-emerald-500/30 hover:shadow-emerald-500/50'}"
        >
          {#if roundStore.state === "RUNNING"}
            <span aria-hidden="true" class="pointer-events-none absolute -inset-1 rounded-full bg-emerald-500/20 animate-ping"></span>
          {/if}
          <div class="flex h-5 w-5 items-center justify-center rounded-full bg-accent">
            <Play class="h-3 w-3 fill-current text-foreground ml-0.5" />
          </div>
          <span>{roundStore.state === "PREPARING" ? "MENUNGGU VIDEO JURI" : roundStore.state === "RUNNING" ? "BERJALAN" : roundStore.closed ? "SELESAI" : roundStore.state === "INCOMPLETE" ? "START ULANG" : "START"}</span>
        </button>

        <button
          type="button"
          disabled={roundStore.busy || (!roundStore.roundInProgress && !roundStore.commandError)}
          onclick={requestStop}
          class="flex h-10 items-center gap-2 rounded-full px-5 text-xs font-black tracking-wider text-white uppercase shadow-lg transition-shadow duration-200 disabled:opacity-40 disabled:cursor-not-allowed bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 active:shadow-none shadow-red-600/30 hover:shadow-red-600/50"
        >
          <div class="flex h-5 w-5 items-center justify-center rounded-full bg-accent">
            <Square class="h-3 w-3 fill-current text-foreground" />
          </div>
          <span>{roundStore.state === "PREPARING" ? "BATALKAN" : "STOP"}</span>
        </button>
      </div>
    </div>
  </div>
  {#if roundStore.commandError}
    <p class="px-3 pb-2 text-xs text-destructive" role="alert">{roundStore.commandError}</p>
  {/if}
</section>

<Dialog.Root bind:open={confirmStop}>
  <Dialog.Content class="border-border bg-card text-foreground sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>Hentikan ronde sekarang?</Dialog.Title>
      <Dialog.Description>
        Jika dihentikan sebelum waktu habis, ronde akan ditandai belum selesai dan perlu diulang.
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Dialog.Cancel>Batal</Dialog.Cancel>
      <Dialog.Action
        variant="destructive"
        disabled={roundStore.busy}
        onclick={() => {
          confirmStop = false;
          onStopRound();
        }}
      >
        Hentikan Ronde
      </Dialog.Action>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
