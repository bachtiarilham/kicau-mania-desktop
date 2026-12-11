<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { ArrowDown, ArrowUp, Trash2, Upload } from "@lucide/svelte";
  import { Button } from "$lib/components/ui/button";
  import { engine } from "$lib/domains/engine/handler.svelte";
  import { auth } from "$lib/domains/auth/handler.svelte";
  import { livestream, playingVideo } from "../handler.svelte";

  const pairedArena = $derived(engine.pairing.paired ? String(engine.pairing.arena_id ?? "") : "");
  const arena = $derived(auth.arenaId && auth.arenaId !== pairedArena ? "" : pairedArena);
  const busy = $derived(livestream.editing || livestream.uploading);
  let deleteID = $state("");
  let now = $state(Date.now());
  const primaryBusy = $derived(!engine.connected || !livestream.status.enabled || !livestream.status.primary || livestream.changingPrimary || livestream.toggling);
  const active = $derived(playingVideo(livestream.status.primary, now));
  const duration = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  };
  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(timer);
  });

  $effect(() => {
    const id = arena;
    untrack(() => void livestream.loadPlaylist(id));
  });
</script>

<section class="mx-auto w-full max-w-3xl space-y-5">
  <header class="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h1 class="text-xl font-semibold">Kelola Video Siaran</h1>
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
    <p role="status" class="text-sm text-muted-foreground">Hubungkan Local App ke arena untuk mengelola video siaran.</p>
  {:else if !arena}
    <p role="status" class="text-sm text-muted-foreground">Arena yang terhubung berbeda dengan arena akun operator.</p>
  {:else}
    <section class="space-y-2 rounded-md border bg-card p-3" aria-label="Tayangan utama">
      <p class="text-sm font-semibold">Tayangan Utama</p>
      <p class="text-sm text-muted-foreground" role="status">
        {livestream.status.enabled ? active?.name || (livestream.status.overview_ready ? "CCTV Overview Arena live" : "Kamera overview belum tersedia") : "Siaran web nonaktif"}
      </p>
      {#if active}
        <div class="flex items-center gap-2 text-xs text-muted-foreground">
          <progress class="w-full" aria-label="Progres video siaran" max={active.duration} value={active.elapsed}></progress>
          <span>{duration(active.elapsed)} / {duration(active.duration)}</span>
        </div>
      {/if}
      <div class="flex flex-wrap gap-2">
        <Button size="sm" disabled={primaryBusy || busy || !livestream.playlist?.ads.length}
          onclick={() => livestream.setPrimary("PLAYLIST")}>Putar Playlist</Button>
        <Button size="sm" variant="outline" disabled={primaryBusy || !active}
          onclick={() => livestream.setPrimary("OVERVIEW")}>Kembali ke Overview</Button>
      </div>
      {#if livestream.primaryError}<p class="text-sm text-destructive" role="alert">{livestream.primaryError}</p>{/if}
    </section>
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
            <span class="min-w-0 break-all text-sm">{ad.name}{ad.duration_ms ? " Â· " + duration(ad.duration_ms) : ""}</span>
            <div class="flex items-center gap-1">
              <Button size="sm" variant="outline" disabled={primaryBusy || busy} onclick={() => livestream.setPrimary("VIDEO", ad.id)}>Putar</Button>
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
      <p class="rounded-md border border-dashed p-5 text-sm text-muted-foreground">Belum ada video siaran.</p>
    {/if}
  {/if}
</section>
