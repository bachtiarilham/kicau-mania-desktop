import { message, type Row } from "$lib/shared/api";
import { isActiveSession, readSession } from "$lib/domains/sessions/usecase";
import { arenaCameraID } from "$lib/domains/cameras/components/camera-slots";
import type { Relay, Restream } from "./model";
import { DesktopEngineRepository } from "./repository";
import { buildPublicRestreams, EngineUseCase, resolvePublicRelayStatus } from "./usecase";

class Engine {
  private readonly repo = new DesktopEngineRepository();
  private readonly usecase = new EngineUseCase(this.repo);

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

  get running() {
    return !!this.session?.id && ["RUNNING", "DEGRADED"].includes(this.session.state);
  }

  get active() {
    return isActiveSession(this.session);
  }

  get publicRestreams(): Restream[] {
    return buildPublicRestreams(this.channels, this.publicTargets);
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
    return resolvePublicRelayStatus({
      active: this.active,
      connected: this.connected,
      session: this.session,
      publicRelays: this.publicRelays,
    });
  }

  async connect(readOnly = false) {
    this.error = "";
    if (readOnly) {
      await this.refresh(true);
      return;
    }
    try {
      const b = await this.usecase.repo.bootstrap();
      this.networks = b.networks || [];
      this.connected = true;
      await this.refresh();
      try {
        this.configuration = await this.usecase.repo.getConfiguration();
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
        const b = await this.usecase.repo.bootstrap();
        this.networks = b.networks || [];
      }
      const status = await this.usecase.repo.getStatus();
      if (stale()) return;
      if (typeof status.configured !== "boolean") throw Error("Status konfigurasi engine tidak valid");
      this.publicBroadcastSupported = status.public_broadcast_supported === true;
      this.notice = status.advice || status.capacity_notice || "";
      if (readOnly) {
        const channels = status.configured ? await this.usecase.repo.getChannels() : [];
        if (stale()) return;
        if (!Array.isArray(channels)) throw Error("Daftar channel engine tidak valid");
        this.channels = channels;
        this.session = readSession(status.session);
        this.connected = true;
        this.error = "";
        return;
      }
      if (!status.configured) {
        const pairing = await this.usecase.repo.getPairing();
        if (stale()) return;
        this.pairing = pairing;
        this.channels = [];
        this.publicTargets = [];
        this.publicRelays = null;
        this.session = null;
        this.connected = true;
        this.error = "";
        if (!this.notice) this.notice = "Engine terhubung. Konfigurasikan NVR sebelum memulai sesi.";
        return;
      }
      const session = readSession(status.session);
      const hasPublicRelay =
        isActiveSession(session) &&
        (session?.public_broadcast ||
          (Array.isArray(session?.restreams) &&
            (session.restreams as Restream[]).some(({ channel_id, target }) => target === `public-${channel_id}`)));
      const [channels, pairing, relays] = await Promise.all([
        this.usecase.repo.getChannels(),
        this.usecase.repo.getPairing(),
        hasPublicRelay ? this.usecase.repo.getRestreams().catch(() => null) : null,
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
      const session = readSession(
        await this.usecase.repo.startSession({
          id,
          channels: this.channels.filter((c) => c.id !== arenaCameraID).map((c) => c.id),
          restreams: this.publicEnabled && !this.automaticBroadcast ? this.publicRestreams : [],
          ...(this.publicEnabled && this.automaticBroadcast ? { public_broadcast: true } : {}),
          ...(competition ? { competition } : {}),
        }),
      );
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
      const session = readSession(await this.usecase.repo.stopSession(id, complete === undefined ? {} : { complete }));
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
    const offMetric = this.usecase.repo.subscribe("engine:metric", (v) => {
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
    const offPlayer = this.usecase.repo.subscribe("player:status", (v) => {
      this.playerStatus[v.channel_id] = v;
    });
    return () => {
      offMetric();
      offPlayer();
    };
  }
}

export const engine = new Engine();
