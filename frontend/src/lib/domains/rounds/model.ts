export type ZoneId = "A" | "B" | "C" | "D";

export type RoundState = "IDLE" | "PREPARING" | "RUNNING" | "INCOMPLETE" | "FINISHED";

export interface ParticipantMapping {
  registrationId: string;
  gantanganId: string;
  gantanganNumber: number;
  birdName: string;
  birdCode?: string;
  ownerName: string;
  ownerPhone?: string;
  registrantName?: string;
  registrantPhone?: string;
  channelId?: string;
  uploadEligible?: boolean;
}

export interface JudgeZoneScheduleItem {
  rotation: number;
  zone: ZoneId;
  range: string;
  startClock: string;
  endClock: string;
}

export type RoundSelection = {
  eventId: string;
  roundId: string;
  eventName: string;
  sessionName: string;
  eventDate?: string;
  arenaName?: string;
  roundNumber?: number;
  cloudStatus?: string;
  startTime: string;
  endTime: string;
  jurors: string[];
  jurorIds?: string[];
  participants?: ParticipantMapping[];
};

export type RoundSnapshot = Omit<RoundSelection, "participants"> & {
  arenaId: string;
  participants: Pick<ParticipantMapping, "gantanganNumber" | "birdName" | "ownerName">[] | null;
  state: Exclude<RoundState, "IDLE">;
  elapsedMs: number;
  runId: string;
  requiredJudges?: number[];
  reportingJudges?: number[];
  readyJudges?: number[];
};

export type RoundStorageData = Partial<RoundSelection> & {
  checkedGantangan?: Record<string, Record<number, boolean>>;
};

export const ROUND_ZONES: ZoneId[] = ["A", "B", "C", "D"];
export const ROUND_RANGES = ["G01 – G06", "G07 – G12", "G13 – G18", "G19 – G24"];
export const ROUND_REGULAR_SECONDS = 120;
export const ROUND_FINAL_SECONDS = 30;
export const ROUND_REGULAR_END = ROUND_ZONES.length * ROUND_REGULAR_SECONDS;
export const ROUND_DURATION_SECONDS = ROUND_REGULAR_END + ROUND_ZONES.length * ROUND_FINAL_SECONDS;
export const roundMilestones = [
  ...Array.from({ length: ROUND_ZONES.length + 1 }, (_, index) => index * ROUND_REGULAR_SECONDS),
  ROUND_DURATION_SECONDS,
];
export const ROUND_STORAGE_KEY = "kicau_cloud_round_v1";
