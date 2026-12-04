import { api } from "$lib/shared/api";
import { ROUND_STORAGE_KEY, type RoundSnapshot, type RoundStorageData } from "./model";

const roundPath = "/api/v1/local/round";

export interface RoundRepository {
  loadStorage(): RoundStorageData;
  saveStorage(data: RoundStorageData): void;
  getLocalRound(): Promise<RoundSnapshot | null>;
  startLocalRound(payload: Record<string, unknown>): Promise<RoundSnapshot>;
  reportJudgeReady(report: { runId: string; slot: number; ready: boolean }): Promise<RoundSnapshot>;
  stopLocalRound(ids: { arenaId: string; roundId: string }): Promise<RoundSnapshot>;
  moveCloudRound(arenaId: string, roundId: string, action: "start" | "begin-judging", expected: string, next: string): Promise<void>;
  createSessionID(): Promise<string>;
  bindParticipants(payload: {
    engine_id: string;
    session_id: string;
    round_id: string;
    mappings: { channel_id: string; registration_id: string; gantangan_id: string }[];
  }): Promise<unknown>;
}

export class DesktopRoundRepository implements RoundRepository {
  loadStorage(): RoundStorageData {
    if (typeof localStorage === "undefined") return {};
    try {
      return JSON.parse(localStorage.getItem(ROUND_STORAGE_KEY) ?? "{}") as RoundStorageData;
    } catch {
      return {};
    }
  }

  saveStorage(data: RoundStorageData): void {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(ROUND_STORAGE_KEY, JSON.stringify(data));
    } catch {
      return;
    }
  }

  getLocalRound(): Promise<RoundSnapshot | null> {
    return api.engine<RoundSnapshot | null>("GET", roundPath);
  }

  startLocalRound(payload: Record<string, unknown>): Promise<RoundSnapshot> {
    return api.engine<RoundSnapshot>("POST", `${roundPath}/start`, payload);
  }

  reportJudgeReady(report: { runId: string; slot: number; ready: boolean }): Promise<RoundSnapshot> {
    return api.engine<RoundSnapshot>("POST", `${roundPath}/ready`, report);
  }

  stopLocalRound(ids: { arenaId: string; roundId: string }): Promise<RoundSnapshot> {
    return api.engine<RoundSnapshot>("POST", `${roundPath}/stop`, ids);
  }

  async moveCloudRound(
    arenaId: string,
    roundId: string,
    action: "start" | "begin-judging",
    expected: string,
    next: string,
  ): Promise<void> {
    try {
      await api.roundAction(arenaId, roundId, action, expected);
    } catch (error) {
      const cloud = await api.cloud(`/arenas/${encodeURIComponent(arenaId)}/rounds/${encodeURIComponent(roundId)}`).catch(() => null);
      if (cloud?.status !== next) throw error;
    }
  }

  createSessionID(): Promise<string> {
    return api.sessionID();
  }

  bindParticipants(payload: {
    engine_id: string;
    session_id: string;
    round_id: string;
    mappings: { channel_id: string; registration_id: string; gantangan_id: string }[];
  }): Promise<unknown> {
    return api.bind(payload);
  }
}
