import { api, message, type Row } from "$lib/services/api";
import { isActiveSession, readSession } from "./session-state";
import { arenaCameraID } from "$lib/components/cameras/camera-slots";
type Restream = { channel_id: string; target: string };
type Relay = Restream & { state: string };

class Engine {
  overlay = $state(false);
  draftID = $state("");
  session = $state<Row | null>(null);
  channels = $state<Row[]>([]);
  publicEnabled = $state(false);
  private publicBroadcastSupported = $state(false);
  private publicTargets = $state<string[]>([]);
  private publicRelays = $state<Relay[] | null>(null);
  networks = $state<Row[]>([]);
  configuration = $state<Row | null>(null);
  pairing = $state<Row>({ paired: false });
  error = $state("");
  notice = $state("");
  connected = $state(false);
  busy = $state(false);
  metrics = $state<Record<string, Row>>({});
  playerStatus = $state<Record<string, Row>>({});
  metricConnection = $state("disconnected");
  private mutationVersion = 0;
  private refreshVersion = 0;
  get running() { return !!this.session?.id && ["RUNNING", "DEGRADED"].includes(this.session.state); }
  get active() { return isActiveSession(this.session); }
  get publicRestreams(): Restream[] {
    return this.channels.flatMap(({ id }) => {
      const target = `public-${id}`;
      return typeof id === "string" && id !== arenaCameraID && this.publicTargets.includes(target)
        ? [{ channel_id: id, target }]
        : [];
    });
  }
  get automaticBroadcast(): boolean {
    return this.publicBroadcastSupported && this.pairing.paired === true;
  }
  get publicCameraCount(): number {
    return this.automaticBroadcast
      ? this.channels.filter(({ id }) => id !== arenaCameraID).length
      : this.publicRestreams.length;
  }
  get publicRelayStatus(): string | null {
    if (this.active && this.session?.public_broadcast) {
      if (this.session.public_broadcast_state === "FAILED") return "Siaran publik gagal disiapkan. Sesi lokal tetap berjalan.";
      if (this.session.public_broadcast_state !== "PUBLISHING") return "Menyiapkan siaran publik…";
      if (!this.publicRelays) return "Status relay publik belum tersedia";
      const active = this.publicRelays.filter(({ target, state }) => target.startsWith("live-") && state === "RUNNING").length;
      const count = this.session.channels.filter((id: string) => id !== arenaCameraID).length;
      return `Relay publik ${active}/${count} aktif`;
    }
    if (!this.active || !Array.isArray(this.session?.restreams)) return null;
    const expected = (this.session.restreams as Restream[]).filter(({ channel_id, target }) => target === `public-${channel_id}`);
    if (!expected.length) return null;
    if (!this.connected || !this.publicRelays) return "Status relay publik belum tersedia";
    const running = expected.filter(({ channel_id, target }) => this.publicRelays?.some((relay) =>
      relay.channel_id === channel_id && relay.target === target && relay.state === "RUNNING",
    )).length;
    return `Relay publik ${running}/${expected.length} aktif`;
  }
  async connect(readOnly = false) {
    this.error = "";
    if (readOnly) {
      await this.refresh(true);
      return;
    }
    try {
      const b = await api.bootstrap();
      this.networks = b.networks || [];
      this.connected = true;
      await this.refresh();
      try {
        this.configuration = await api.engine(
          "GET",
          "/api/v1/setup/configuration",
        );
      } catch (e) {
        this.error = message(e);
      }
    } catch (e) {
      this.connected = false;
      this.error = message(e);
    }
  }
  async refresh(readOnly = false) {
    if (this.busy) return;
    const request = ++this.refreshVersion;
    const mutation = this.mutationVersion;
    const stale = () => request !== this.refreshVersion || mutation !== this.mutationVersion;
    try {
      if (!this.connected && !readOnly) {
        const b = await api.bootstrap();
        this.networks = b.networks || [];
      }
      const status = await api.engine<Row>("GET", "/api/v1/local/status");
      if (stale()) return;
      if (typeof status.configured !== "boolean")
        throw Error("Status konfigurasi engine tidak valid");
      this.publicBroadcastSupported = status.public_broadcast_supported === true;
      this.notice = status.advice || status.capacity_notice || "";
      if (readOnly) {
        const channels = status.configured ? await api.engine<Row[]>("GET", "/api/v1/channels") : [];
        if (stale()) return;
        if (!Array.isArray(channels)) throw Error("Daftar channel engine tidak valid");
        this.channels = channels;
        this.session = readSession(status.session);
        this.connected = true;
        this.error = "";
        return;
      }
      if (!status.configured) {
        const pairing = await api.engine<Row>("GET", "/api/v1/desktop/cloud");
        if (stale()) return;
        this.pairing = pairing;
        this.channels = [];
        this.publicTargets = [];
        this.publicRelays = null;
        this.session = null;
        this.connected = true;
        this.error = "";
        if (!this.notice)
          this.notice =
            "Engine terhubung. Konfigurasikan NVR sebelum memulai sesi.";
        return;
      }
      // Session belongs to this status snapshot. A separate session request can
      // race Start/Stop or a backend restart and restore an obsolete UI state.
      const session = readSession(status.session);
      const hasPublicRelay = isActiveSession(session) && (session?.public_broadcast || Array.isArray(session?.restreams) &&
        (session.restreams as Restream[]).some(({ channel_id, target }) => target === `public-${channel_id}`));
      const [channels, pairing, relays] = await Promise.all([
        api.engine<Row[]>("GET", "/api/v1/channels"),
        api.engine<Row>("GET", "/api/v1/desktop/cloud"),
        hasPublicRelay ? api.engine<Relay[]>("GET", "/api/v1/restreams").catch(() => null) : null,
      ]);
      if (stale()) return;
      if (!Array.isArray(channels)) throw Error("Daftar channel engine tidak valid");
      this.channels = channels;
      this.session = session;
      this.publicTargets = Array.isArray(status.targets) ? status.targets.filter((target) => typeof target === "string") : [];
      this.publicRelays = Array.isArray(relays) ? relays : null;
      this.pairing = pairing;
      this.connected = true;
      this.error = "";
    } catch (e) {
      if (stale()) return;
      this.connected = false;
      this.error = message(e);
    }
  }
  async start(id: string, competition?: Row) {
    if (this.busy) throw Error("Operasi sesi masih berlangsung");
    ++this.mutationVersion;
    this.busy = true;
    try {
      const session = readSession(await api.engine("POST", "/api/v1/media/sessions", {
        id,
        channels: this.channels.filter((c) => c.id !== arenaCameraID).map((c) => c.id),
        restreams: this.publicEnabled && !this.automaticBroadcast ? this.publicRestreams : [],
        ...(this.publicEnabled && this.automaticBroadcast ? { public_broadcast: true } : {}),
        ...(competition ? { competition } : {}),
      }));
      if (!session) throw Error("Engine tidak mengembalikan sesi yang dimulai");
      this.publicRelays = null;
      this.session = session;
      this.error = "";
    } catch (e) {
      this.error = message(e);
      throw e;
    } finally {
      ++this.mutationVersion;
      this.busy = false;
    }
  }
  async stop(complete?: boolean) {
    const id = this.session?.id;
    if (!id || !this.active || this.busy) return;
    ++this.mutationVersion;
    this.busy = true;
    try {
      const session = readSession(await api.engine(
        "POST",
        `/api/v1/media/sessions/${id}/stop`,
        complete === undefined ? {} : { complete },
      ));
      if (!session) throw Error("Engine tidak mengembalikan status Stop");
      this.session = session;
      this.error = "";
    } catch (e) {
      this.error = message(e);
      if (complete !== undefined) throw e;
    } finally {
      ++this.mutationVersion;
      this.busy = false;
    }
  }
  listen() {
    const offMetric = api.on("engine:metric", (v) => {
      if (v.connection) {
        this.metricConnection = v.connection;
        return;
      }
      if (v.channel_id) {
        const old = this.metrics[v.channel_id]?.history || [];
        this.metrics[v.channel_id] = {
          ...v,
          history: [...old.slice(-49), v.peak_dbfs],
        };
      }
    });
    const offPlayer = api.on("player:status", (v) => {
      this.playerStatus[v.channel_id] = v;
    });
    return () => {
      offMetric();
      offPlayer();
    };
  }
}
export const engine = new Engine();
