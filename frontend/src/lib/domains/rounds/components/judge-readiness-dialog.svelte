<script lang="ts">
  import { CheckCircle2, Circle, LoaderCircle } from "@lucide/svelte";
  import * as Dialog from "$lib/components/ui/alert-dialog";
  import { Button } from "$lib/components/ui/button";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { roundStore } from "../handler.svelte";

  $effect(() => {
    if (roundStore.state !== "PREPARING") return;
    engine.preparationOverlay = true;
    return () => { engine.preparationOverlay = false; };
  });
</script>

<Dialog.Root open={roundStore.state === "PREPARING"}>
  <Dialog.Content escapeKeydownBehavior="ignore" class="border-border bg-card text-foreground sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title class="flex items-center gap-2 text-base font-bold">
        <LoaderCircle aria-hidden="true" class="size-5 animate-spin text-amber-500 motion-reduce:animate-none" />
        Menunggu video di PC juri
      </Dialog.Title>
      <Dialog.Description>
        Timer ronde mulai otomatis setelah video tampil di semua PC juri yang ditugaskan.
      </Dialog.Description>
    </Dialog.Header>

    <div class="space-y-2">
      <p role="status" class="text-sm font-semibold tabular-nums">
        {roundStore.readyJudges.length} dari {roundStore.requiredJudges.length} PC juri siap
      </p>
      <ul aria-label="Kesiapan PC juri" class="divide-y divide-border rounded-lg border border-border">
        {#each roundStore.requiredJudges as slot (slot)}
          {@const ready = roundStore.readyJudges.includes(slot)}
          <li class="flex items-center gap-2 px-3 py-2 text-sm">
            {#if ready}
              <CheckCircle2 aria-hidden="true" class="size-4 shrink-0 text-emerald-500" />
            {:else}
              <Circle aria-hidden="true" class="size-4 shrink-0 text-amber-500" />
            {/if}
            <span class="min-w-0 flex-1 break-words">{roundStore.jurors[slot] || `Juri ${slot + 1}`}</span>
            <span class="shrink-0 text-xs text-muted-foreground">
              {ready ? "Siap" : roundStore.reportingJudges === null ? "Menunggu" :
                roundStore.reportingJudges.includes(slot) ? "Menunggu video" : "Belum melapor"}
            </span>
          </li>
        {/each}
      </ul>
    </div>

    {#if roundStore.commandError}
      <p class="text-xs text-destructive" role="alert">{roundStore.commandError}</p>
    {/if}
    <Dialog.Footer>
      <Button variant="outline" disabled={roundStore.busy} onclick={() => roundStore.stopRound()}>
        Batalkan persiapan
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
