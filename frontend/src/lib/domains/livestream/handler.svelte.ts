import { api, message } from "$lib/shared/api";

type ProgramStatus = {
  enabled: boolean;
  state: "OFF" | "CONNECTING" | "ADS" | "LIVE" | "ERROR";
  overview_ready?: boolean;
  primary?: PrimaryPlayback;
};

type Ad = { id: string; name: string; duration_ms?: number };
type PrimaryType = "OVERVIEW" | "VIDEO" | "PLAYLIST";
type PrimaryPlayback = { type: PrimaryType; playback_id?: string; started_at_ms?: number; videos?: Ad[] };

export function playingVideo(primary: PrimaryPlayback | undefined, now: number) {
  if (!primary?.started_at_ms || primary.type === "OVERVIEW" || !primary.videos?.length) return;
  const elapsed = now - primary.started_at_ms;
  const total = primary.videos.reduce((sum, video) => sum + (video.duration_ms ?? 0), 0);
  if (elapsed < 0 || total === 0 || (primary.type === "VIDEO" && elapsed >= total)) return;
  let position = elapsed % total;
  for (const video of primary.videos) {
    const duration = video.duration_ms ?? 0;
    if (position < duration) return { ...video, elapsed: position, duration };
    position -= duration;
  }
}
type Playlist = { arena_name: string; revision: number; ads: Ad[] };

const programPath = "/api/v1/desktop/livestream";
const adsPath = programPath + "/ads";

class Livestream {
  status = $state<ProgramStatus>({ enabled: false, state: "OFF" });
  statusError = $state("");
  toggling = $state(false);
  changingPrimary = $state(false);
  primaryError = $state("");
  playlist = $state<Playlist | null>(null);
  arena = $state("");
  loading = $state(false);
  editing = $state(false);
  uploadArena = $state("");
  uploading = $state(false);
  uploadPercent = $state<number | null>(null);
  uploadResult = $state("");
  uploadError = $state("");
  playlistError = $state("");
  private statusVersion = 0;
  private playlistVersion = 0;

  async refreshStatus() {
    if (this.toggling || this.changingPrimary) return;
    const version = ++this.statusVersion;
    try {
      const status = await api.engine<ProgramStatus>("GET", programPath);
      if (version !== this.statusVersion) return;
      this.status = status;
      this.statusError = "";
    } catch (error) {
      if (version === this.statusVersion) this.statusError = message(error);
    }
  }

  async toggle(enabled: boolean) {
    if (this.toggling || this.changingPrimary) return;
    ++this.statusVersion;
    this.toggling = true;
    try {
      this.status = await api.engine<ProgramStatus>("POST", programPath, { enabled });
      this.statusError = "";
    } catch (error) {
      this.statusError = message(error);
    } finally {
      this.toggling = false;
    }
  }

  async setPrimary(type: PrimaryType, videoID?: string) {
    if (this.changingPrimary || this.toggling || !this.status.enabled || !this.status.primary) return;
    ++this.statusVersion;
    this.changingPrimary = true;
    this.primaryError = "";
    const revision = this.playlist?.revision;
    try {
      this.status = await api.engine<ProgramStatus>("POST", programPath + "/primary", {
        type, video_id: videoID, command_id: crypto.randomUUID().replaceAll("-", ""),
        expected_id: this.status.primary.playback_id,
      });
    } catch (error) {
      this.primaryError = message(error);
    } finally {
      this.changingPrimary = false;
      void this.refreshStatus();
    }
    if (this.arena && revision !== undefined && this.playlist?.ads.some((ad) => !ad.duration_ms)) {
      void this.loadPlaylist(this.arena);
    }
  }

  async loadPlaylist(arena: string) {
    const version = ++this.playlistVersion;
    if (arena !== this.arena) this.playlist = null;
    this.arena = arena;
    this.playlistError = "";
    this.loading = !!arena;
    if (!arena) return;
    try {
      const playlist = await api.engine<Playlist>("GET", adsPath);
      if (version === this.playlistVersion) this.applyPlaylist(playlist, arena);
    } catch (error) {
      if (version === this.playlistVersion) this.playlistError = message(error);
    } finally {
      if (version === this.playlistVersion) this.loading = false;
    }
  }

  private applyPlaylist(playlist: Playlist, arena: string) {
    if (arena === this.arena && playlist.revision >= (this.playlist?.revision ?? 0)) {
      this.playlist = playlist;
    }
  }

  async upload() {
    const arena = this.arena;
    if (!arena || this.uploading || this.editing) return;
    this.uploadArena = arena;
    this.uploading = true;
    this.uploadPercent = null;
    this.uploadResult = "";
    this.uploadError = "";
    const off = api.on("livestream:upload", (value) => {
      if (typeof value === "number") this.uploadPercent = value;
    });
    try {
      const playlist = await api.uploadLiveAd<Playlist>();
      if (!playlist) return;
      this.applyPlaylist(playlist, arena);
      this.uploadResult = "Video iklan berhasil ditambahkan.";
    } catch (error) {
      const reason = message(error);
      this.uploadError = reason.includes("(400)")
        ? "Video ditolak. Gunakan MP4 dengan video H.264, audio AAC jika ada, dan ukuran maksimal 128 MiB."
        : reason.includes("(409)")
          ? "Playlist sudah penuh atau akses arena berubah. Muat ulang playlist."
          : reason;
    } finally {
      off();
      this.uploading = false;
    }
  }

  async edit(ids: string[]) {
    const arena = this.arena;
    if (!arena || !this.playlist || this.editing || this.uploading) return;
    this.editing = true;
    this.playlistError = "";
    try {
      const playlist = await api.engine<Playlist>("POST", adsPath + "/edit", {
        revision: this.playlist.revision, ids,
      });
      this.applyPlaylist(playlist, arena);
    } catch (error) {
      if (arena !== this.arena) return;
      const detail = message(error);
      if (detail.includes("(409)")) {
        await this.loadPlaylist(arena);
        const refreshError = this.playlistError;
        this.playlistError = refreshError || "Playlist diubah dari sesi lain. Daftar terbaru sudah dimuat.";
      } else {
        this.playlistError = detail;
      }
    } finally {
      this.editing = false;
    }
  }

  move(index: number, step: number) {
    const ids = this.playlist?.ads.map(({ id }) => id);
    if (!ids || index + step < 0 || index + step >= ids.length) return;
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    return this.edit(ids);
  }

  remove(id: string) {
    return this.edit(this.playlist?.ads.filter((ad) => ad.id !== id).map((ad) => ad.id) ?? []);
  }
}

export const livestream = new Livestream();
