import { engine } from "$lib/domains/engine/handler.svelte";
import { auth } from "$lib/domains/auth/handler.svelte";
import { message } from "$lib/shared/api";
import { cameraSlots, gantanganChannels } from "$lib/domains/cameras/components/camera-slots";
import {
  ROUND_DURATION_SECONDS,
  ROUND_FINAL_SECONDS,
  ROUND_REGULAR_END,
  ROUND_REGULAR_SECONDS,
  roundMilestones,
  type ParticipantMapping,
  type RoundSelection,
  type RoundSnapshot,
  type RoundState,
  type ZoneId,
} from "./model";
import { DesktopRoundRepository } from "./repository";
import {
  getJudgeAssignedZone,
  getJudgeRotationSchedule,
  getRoundInterval,
  getRoundProgress,
  resolveJudgeIndex,
  RoundUseCase,
} from "./usecase";

export {
  getJudgeAssignedZone,
  getJudgeRotationSchedule,
  getRoundInterval,
  getRoundProgress,
  roundMilestones,
};
export type { ParticipantMapping, ZoneId };

class RoundStore {
  private readonly repo = new DesktopRoundRepository();
  private readonly usecase = new RoundUseCase(this.repo);

  eventName = $state("");
  eventDate = $state("");
  arenaName = $state("");
  roundNumber = $state(0);
  cloudStatus = $state("");
  sessionName = $state("");
  startTime = $state("");
  endTime = $state("");
  jurors = $state<string[]>([]);
  jurorIds = $state<string[]>([]);
  eventId = $state("");
  roundId = $state("");
  participants = $state<ParticipantMapping[]>([]);
  state = $state<RoundState>("IDLE");
  checkedGantangan = $state<Record<string, Record<number, boolean>>>({});
  elapsedSeconds = $state(0);
  busy = $state(false);
  commandError = $state("");
  syncError = $state("");
  requiredJudges = $state<number[]>([]);
  reportingJudges = $state<number[] | null>(null);
  readyJudges = $state<number[]>([]);
  judgeVideoNotice = $state("");

  readonly totalDurationSeconds = ROUND_DURATION_SECONDS;
  interval = $derived(getRoundInterval(this.elapsedSeconds));
  intervalLabel = $derived(this.interval.final ? `Putaran akhir ${this.interval.index + 1}/4` : `Rotasi ${this.interval.index + 1}/4`);
  roundRemainingSeconds = $derived(ROUND_DURATION_SECONDS - this.elapsedSeconds);
  rotationRemainingSeconds = $derived(this.interval.end - this.elapsedSeconds);
  timeUpDialog = $derived(this.state === "RUNNING" && this.elapsedSeconds === ROUND_DURATION_SECONDS);
  closed = $derived(this.state === "FINISHED" || ["JUDGING", "CLOSED", "CANCELLED"].includes(this.cloudStatus));
  nextZoneElapsed = $derived(this.interval.end === ROUND_REGULAR_END ? ROUND_REGULAR_END + ROUND_FINAL_SECONDS : this.interval.end);
  zoneRemainingSeconds = $derived(this.nextZoneElapsed - this.elapsedSeconds);
  private timer: ReturnType<typeof setInterval> | undefined;
  private anchor = 0;
  private preparingSince = 0;
  runId = $state("");
  roundInProgress = $derived(this.state === "PREPARING" || this.state === "RUNNING");
  judgeRoundActive = $derived(this.state === "RUNNING" && this.roundRemainingSeconds > 0);
  judgeHasRoundAssignment = $derived(this.roundId !== "" && this.judgeIndex !== null);
  judgeZone = $derived.by(() => {
    const judgeIndex = this.judgeIndex;
    return (this.state === "PREPARING" || this.judgeRoundActive) && this.judgeHasRoundAssignment && judgeIndex !== null
      ? getJudgeAssignedZone(judgeIndex, this.elapsedSeconds)
      : null;
  });
  nextJudgeZone = $derived.by(() => {
    const judgeIndex = this.judgeIndex;
    return this.judgeRoundActive && judgeIndex !== null && this.nextZoneElapsed < this.totalDurationSeconds
      ? getJudgeAssignedZone(judgeIndex, this.nextZoneElapsed)
      : null;
  });
  judgeZoneWarning = $derived(this.nextJudgeZone && this.zoneRemainingSeconds >= 1 && this.zoneRemainingSeconds <= 10
    ? { zone: this.nextJudgeZone, seconds: this.zoneRemainingSeconds }
    : null);

  private pendingJudgeVideo(now: number): string {
    if (!engine.connected) return engine.error || "Menghubungkan ke engine arena…";
    if (!engine.channels.length) return "Daftar kamera arena masih kosong.";
    if (engine.overlay || !this.judgeZone) return "Menyiapkan monitor juri…";
    const usedSlots = new Set(this.participants.map(({ gantanganNumber }) => gantanganNumber));
    const waiting = cameraSlots(engine.channels).filter((slot) => {
      if (slot.zone !== this.judgeZone || (!slot.attached && !usedSlots.has(slot.number))) return false;
      const status = engine.playerStatus[slot.id];
      return !slot.attached || status?.state !== "PLAYING" || !(Number(status.displayed) > 0 &&
        Number(status.observedAt) >= this.preparingSince && now - Number(status.observedAt) < 3500);
    });
    if (!waiting.length) return "";
    const slots = waiting.map(({ number, attached }) => `G${String(number).padStart(2, "0")}${attached ? "" : " (kamera belum terpasang)"}`);
    return `Menunggu video · ${slots.join(", ")}`;
  }

  constructor() {
    const saved = this.repo.loadStorage();
    this.setSelection(saved);
    this.checkedGantangan = saved.checkedGantangan ?? {};
  }

  private setSelection(config: Partial<RoundSelection>) {
    this.eventId = config.eventId ?? "";
    this.roundId = config.roundId ?? "";
    this.eventName = config.eventName ?? "";
    this.eventDate = config.eventDate ?? "";
    this.arenaName = config.arenaName ?? "";
    this.roundNumber = config.roundNumber ?? 0;
    this.cloudStatus = config.cloudStatus ?? "";
    this.sessionName = config.sessionName ?? "";
    this.startTime = config.startTime ?? "";
    this.endTime = config.endTime ?? "";
    this.jurors = [...(config.jurors ?? [])];
    this.jurorIds = [...(config.jurorIds ?? [])];
    this.participants = [...(config.participants ?? [])];
  }

  private saveToStorage() {
    this.repo.saveStorage({
      eventId: this.eventId,
      roundId: this.roundId,
      eventName: this.eventName,
      sessionName: this.sessionName,
      eventDate: this.eventDate,
      arenaName: this.arenaName,
      roundNumber: this.roundNumber,
      cloudStatus: this.cloudStatus,
      startTime: this.startTime,
      endTime: this.endTime,
      jurors: this.jurors,
      jurorIds: this.jurorIds,
      participants: this.participants,
      checkedGantangan: this.checkedGantangan,
    });
  }

  setCloudRound(config: RoundSelection) {
    const sameRound = !!config.roundId && config.roundId === this.roundId && config.eventId === this.eventId;
    this.setSelection(config);
    if (!sameRound) this.resetRound();
    this.saveToStorage();
  }

  selectCloudEvent(eventId: string, eventName: string, eventDate = "", arenaName = "") {
    if (eventId && this.eventId === eventId) {
      this.eventName = eventName;
      this.eventDate = eventDate || this.eventDate;
      this.arenaName = arenaName || this.arenaName;
      this.saveToStorage();
      return;
    }
    this.setCloudRound({ eventId, roundId: "", eventName, eventDate, arenaName, sessionName: "", startTime: "", endTime: "", jurors: [] });
  }

  clearCloudRound() {
    this.selectCloudEvent("", "");
  }

  getParticipantByGantangan(num: number) {
    return this.participants.find((participant) => participant.gantanganNumber === num);
  }

  isGantanganChecked(roundId: string, num: number) {
    return Boolean(roundId && this.checkedGantangan[roundId]?.[num]);
  }

  toggleGantanganCheck(roundId: string, num: number) {
    this.setAllGantanganChecks(roundId, [num], !this.isGantanganChecked(roundId, num));
  }

  setAllGantanganChecks(roundId: string, nums: number[], checked: boolean) {
    if (!roundId) return;
    const next = { ...this.checkedGantangan[roundId] };
    for (const num of nums) next[num] = checked;
    this.checkedGantangan = { ...this.checkedGantangan, [roundId]: next };
    this.saveToStorage();
  }

  isJudgeZoneChecked(roundId: string, judgeIndex: number, zone: ZoneId) {
    const item = getJudgeRotationSchedule(judgeIndex).find((rotation) => rotation.zone === zone);
    return Boolean(roundId && roundId === this.roundId && item && this.elapsedSeconds >= item.rotation * ROUND_REGULAR_SECONDS);
  }

  get judgeIndex(): number | null {
    return resolveJudgeIndex(this.jurorIds, this.jurors, auth.userId, auth.userName);
  }

  async recoverOperatorRound(arenaId: string, refreshSelected = false) {
    const selectedRoundId = this.roundId;
    const currentState = this.state;
    const currentRunId = this.runId;
    const started = performance.now();
    const snapshot = await this.usecase.repo.getLocalRound();
    if (
      auth.arenaId !== arenaId ||
      auth.role === "juri" ||
      this.busy ||
      this.roundId !== selectedRoundId ||
      this.state !== currentState ||
      this.runId !== currentRunId ||
      !snapshot ||
      snapshot.arenaId !== arenaId
    ) {
      return;
    }
    if (snapshot.state !== "RUNNING" && snapshot.state !== "PREPARING" && (!refreshSelected || snapshot.roundId !== selectedRoundId)) return;
    if (this.roundId !== snapshot.roundId) this.setRemoteSelection(snapshot);
    this.applyClock(snapshot, (performance.now() - started) / 2);
  }

  followOperatorRound(arenaId: string) {
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        await this.recoverOperatorRound(arenaId, this.roundInProgress);
      } catch {
      } finally {
        pending = false;
      }
    };
    void refresh();
    const poll = setInterval(refresh, 1000);
    return () => clearInterval(poll);
  }

  private setRemoteSelection(snapshot: RoundSnapshot) {
    this.setSelection({
      ...snapshot,
      participants: (snapshot.participants ?? []).map((p) => ({ ...p, registrationId: "", gantanganId: "" })),
    });
  }

  followArena(arenaId: string) {
    let disposed = false;
    let pending = false;
    this.syncError = "Menghubungkan ke server arena…";
    const refresh = async () => {
      if (pending) return;
      pending = true;
      const requestStarted = performance.now();
      try {
        const snapshot = await this.usecase.repo.getLocalRound();
        if (disposed) return;
        const differentArena = !!snapshot && !!arenaId && snapshot.arenaId !== arenaId;
        this.syncError = differentArena ? "Server LAN sedang menjalankan ronde dari arena lain." : "";
        if (!snapshot || differentArena) {
          this.setSelection({});
          this.resetRound();
          return;
        }
        if (this.roundId !== snapshot.roundId || this.runId !== snapshot.runId) {
          this.setRemoteSelection(snapshot);
        }
        this.applyClock(snapshot, (performance.now() - requestStarted) / 2);
        const slot = this.judgeIndex;
        if (snapshot.state === "PREPARING" && slot !== null && this.judgeHasRoundAssignment) {
          const reportStarted = performance.now();
          this.judgeVideoNotice = this.pendingJudgeVideo(reportStarted);
          const updated = await this.usecase.repo.reportJudgeReady({
            runId: snapshot.runId, slot, ready: !this.judgeVideoNotice,
          });
          if (!disposed && updated.runId === this.runId) {
            this.applyClock(updated, (performance.now() - reportStarted) / 2);
          }
        }
      } catch (error) {
        if (!disposed) this.syncError = `Sinkronisasi ronde terputus · ${message(error)}`;
      } finally {
        pending = false;
      }
    };
    void refresh();
    const poll = setInterval(() => void refresh(), 1000);
    return () => {
      disposed = true;
      clearInterval(poll);
      this.stopTicker();
      this.syncError = "";
    };
  }

  async startRound() {
    if (!this.roundId || this.roundInProgress || this.closed || this.busy) return;
    this.busy = true;
    this.commandError = "";
    let started = false;
    try {
      const selection = {
        arenaId: auth.arenaId,
        eventId: this.eventId,
        roundId: this.roundId,
        eventName: this.eventName,
        sessionName: this.sessionName,
        jurors: $state.snapshot(this.jurors),
        startTime: this.startTime,
        endTime: this.endTime,
        arenaName: this.arenaName,
        eventDate: this.eventDate,
        roundNumber: this.roundNumber,
        jurorIds: $state.snapshot(this.jurorIds),
        participants: this.participants
          .filter((participant) => participant.gantanganNumber > 0)
          .map(({ gantanganNumber, birdName, ownerName }) => ({ gantanganNumber, birdName, ownerName })),
      };
      if (!this.arenaName || !this.eventDate || !this.roundNumber) {
        throw Error("Pilih ulang event dan ronde Cloud untuk menentukan folder rekaman.");
      }
      if (this.cloudStatus !== "RUNNING") {
        await this.moveCloudRound("start", "PREPARED", "RUNNING");
      }
      const requestStarted = performance.now();
      const snapshot = await this.usecase.repo.startLocalRound(selection);
      this.applyClock(snapshot, (performance.now() - requestStarted) / 2);
      started = true;
      if (engine.active || engine.busy) return;
      if (!engine.draftID) engine.draftID = await this.usecase.repo.createSessionID();
      if (engine.pairing.engine_id && engine.pairing.arena_id === selection.arenaId) {
        const channels = gantanganChannels(engine.channels);
        const mappings = this.participants.flatMap((participant) => {
          const channel = channels[participant.gantanganNumber - 1];
          return channel?.id && participant.uploadEligible !== false && participant.registrationId && participant.gantanganId
            ? [{ channel_id: channel.id, registration_id: participant.registrationId, gantangan_id: participant.gantanganId }]
            : [];
        });
        if (mappings.length) {
          await this.usecase.repo
            .bindParticipants({ engine_id: engine.pairing.engine_id, session_id: engine.draftID, round_id: selection.roundId, mappings })
            .catch(() => {
              engine.notice = "Pemetaan peserta ke rekaman belum tersinkron ke cloud.";
            });
        }
      }
      const gantangan = Object.fromEntries(
        gantanganChannels(engine.channels).flatMap((channel, index) => (channel?.id ? [[channel.id, index + 1]] : [])),
      );
      await engine.start(engine.draftID, {
        arena_id: selection.arenaId,
        arena_name: this.arenaName,
        event_id: this.eventId,
        event_name: this.eventName,
        event_date: this.eventDate,
        round_id: this.roundId,
        round_number: this.roundNumber,
        gantangan,
      });
      engine.draftID = "";
    } catch (error) {
      if (started) engine.draftID = "";
      this.commandError = `${started ? "Rekaman ronde gagal dimulai" : "Ronde gagal dimulai"} · ${message(error)}`;
    } finally {
      this.busy = false;
    }
  }

  async stopRound(): Promise<boolean> {
    if (this.busy || this.state === "IDLE") return false;
    this.busy = true;
    this.commandError = "";
    try {
      const ids = { arenaId: auth.arenaId, roundId: this.roundId };
      const snapshot = await this.usecase.repo.stopLocalRound(ids);
      this.applyClock(snapshot);
      const complete = snapshot.state === "FINISHED";
      if (engine.active && !engine.busy) await engine.stop(complete);
      if (complete && this.cloudStatus !== "JUDGING") {
        await this.moveCloudRound("begin-judging", "RUNNING", "JUDGING");
      }
      return true;
    } catch (error) {
      this.commandError = `Ronde gagal dihentikan · ${message(error)}`;
      return false;
    } finally {
      this.busy = false;
    }
  }

  private async moveCloudRound(action: "start" | "begin-judging", expected: string, next: string) {
    await this.usecase.repo.moveCloudRound(auth.arenaId, this.roundId, action, expected, next);
    this.cloudStatus = next;
    this.saveToStorage();
  }

  resetRound() {
    this.stopTicker();
    this.state = "IDLE";
    this.elapsedSeconds = 0;
    this.requiredJudges = [];
    this.reportingJudges = null;
    this.readyJudges = [];
    this.judgeVideoNotice = "";
    this.commandError = "";
    this.runId = "";
  }

  private applyClock(snapshot: RoundSnapshot, transitMs = 0) {
    const sameRun = this.runId && this.runId === snapshot.runId;
    const currentElapsed = sameRun && this.state === "RUNNING" && snapshot.state === "RUNNING" ? this.elapsedSeconds * 1000 : 0;
    if (snapshot.state === "PREPARING" && (!sameRun || this.state !== "PREPARING")) {
      this.preparingSince = performance.now();
    }
    this.state = snapshot.state;
    this.requiredJudges = snapshot.requiredJudges ?? [];
    this.reportingJudges = snapshot.reportingJudges ?? null;
    this.readyJudges = snapshot.readyJudges ?? [];
    if (snapshot.state !== "PREPARING") this.judgeVideoNotice = "";
    const elapsedMs = Math.max(currentElapsed, snapshot.elapsedMs + (this.state === "RUNNING" ? transitMs : 0));
    this.anchor = performance.now() - elapsedMs;
    this.runId = snapshot.runId;
    this.elapsedSeconds = Math.min(ROUND_DURATION_SECONDS, Math.floor(elapsedMs / 1000));
    if (this.state !== "RUNNING" || this.elapsedSeconds === ROUND_DURATION_SECONDS) {
      this.stopTicker();
    } else if (!this.timer) {
      this.timer = setInterval(() => {
        this.elapsedSeconds = Math.min(ROUND_DURATION_SECONDS, Math.floor((performance.now() - this.anchor) / 1000));
        if (this.elapsedSeconds === ROUND_DURATION_SECONDS) this.stopTicker();
      }, 100);
    }
  }

  private stopTicker() {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}

export const roundStore = new RoundStore();
