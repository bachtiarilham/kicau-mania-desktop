<script lang="ts">
  import { untrack } from "svelte";
  import { ArrowDown, ArrowUp, Trash2, Upload } from "@lucide/svelte";
  import { Button } from "$lib/components/ui/button";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { auth } from "$lib/domains/auth/handler.svelte";
  import { livestream } from "../handler.svelte";

  const pairedArena = $derived(engine.pairing.paired ? String(engine.pairing.arena_id ?? "") : "");
  const arena = $derived(auth.arenaId && auth.arenaId !== pairedArena ? "" : pairedArena);
  const busy = $derived(livestream.editing || livestream.uploading);
  let deleteID = $state("");

  $effect(() => {
    const id = arena;
    untrack(() => void livestream.loadPlaylist(id));
  });
</script>

<section class="mx-auto w-full max-w-3xl space-y-5">
  <header class="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h1 class="text-xl font-semibold">Kelola Iklan</h1>
      {#if livestream.playlist && arena}
        <p class="text-sm text-muted-foreground">{livestream.playlist.arena_name}</p>
      {/if}
    </div>
    {#if arena}
      <Button onclick={() => livestream.upload()} disabled={busy || !engine.connected || livestream.loading}>
        <Upload size={16} /> Tambah video MP4
      </Button>
    {/if}
  </header>

  {#if !engine.connected}
    <p role="status" class="text-sm text-muted-foreground">Menunggu koneksi Local App.</p>
  {:else if !pairedArena}
    <p role="status" class="text-sm text-muted-foreground">Hubungkan Local App ke arena untuk mengelola iklan.</p>
  {:else if !arena}
    <p role="status" class="text-sm text-muted-foreground">Arena yang terhubung berbeda dengan arena akun operator.</p>
  {:else}
    {#if livestream.uploadArena === arena}
      {#if livestream.uploading}
        <div class="space-y-2 rounded-md border p-3" role="status">
          <p class="text-sm">
            {livestream.uploadPercent === null ? "Memilih video…" :
              livestream.uploadPercent === 100 ? "Memvalidasi dan menyimpan video…" :
              `Mengunggah video ${livestream.uploadPercent}%`}
          </p>
          {#if livestream.uploadPercent !== null && livestream.uploadPercent < 100}
            <progress class="w-full" aria-label="Progres unggah iklan" max="100" value={livestream.uploadPercent}></progress>
          {/if}
        </div>
      {:else if livestream.uploadError}
        <p class="text-sm text-destructive" role="alert">{livestream.uploadError}</p>
      {:else if livestream.uploadResult}
        <p class="text-sm" role="status">{livestream.uploadResult}</p>
      {/if}
    {/if}
    {#if livestream.playlistError}
      <div class="flex items-center gap-2">
        <p class="text-sm text-destructive" role="alert">{livestream.playlistError}</p>
        <Button variant="outline" size="sm" onclick={() => livestream.loadPlaylist(arena)} disabled={busy}>Muat ulang</Button>
      </div>
    {/if}
    {#if livestream.loading}
      <p role="status" class="text-sm text-muted-foreground">Memuat playlist…</p>
    {:else if livestream.playlist?.ads.length}
      <ol class="divide-y rounded-md border bg-card">
        {#each livestream.playlist.ads as ad, index (ad.id)}
          <li class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span class="min-w-0 break-all text-sm">{index + 1}. {ad.name}</span>
            <div class="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label={`Naikkan ${ad.name}`} disabled={busy || index === 0} onclick={() => livestream.move(index, -1)}><ArrowUp size={16} /></Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Turunkan ${ad.name}`} disabled={busy || index === (livestream.playlist?.ads.length ?? 0) - 1} onclick={() => livestream.move(index, 1)}><ArrowDown size={16} /></Button>
              {#if deleteID === ad.id}
                <Button size="sm" variant="destructive" disabled={busy} onclick={() => { deleteID = ""; void livestream.remove(ad.id); }}>Hapus video</Button>
                <Button size="sm" variant="ghost" onclick={() => { deleteID = ""; }}>Batal</Button>
              {:else}
                <Button variant="ghost" size="icon-sm" aria-label={`Hapus ${ad.name}`} disabled={busy} onclick={() => { deleteID = ad.id; }}><Trash2 size={16} /></Button>
              {/if}
            </div>
          </li>
        {/each}
      </ol>
    {:else if livestream.playlist}
      <p class="rounded-md border border-dashed p-5 text-sm text-muted-foreground">Belum ada video iklan.</p>
    {/if}
  {/if}
</section>
