import {
  ROUND_DURATION_SECONDS,
  ROUND_FINAL_SECONDS,
  ROUND_RANGES,
  ROUND_REGULAR_END,
  ROUND_REGULAR_SECONDS,
  ROUND_ZONES,
  roundMilestones,
  type JudgeZoneScheduleItem,
  type RoundState,
  type ZoneId,
} from "./model";
import type { RoundRepository } from "./repository";

export function getRoundInterval(elapsed: number) {
  const second = Math.min(elapsed, ROUND_DURATION_SECONDS - 1);
  if (second < ROUND_REGULAR_END) {
    const index = Math.floor(second / ROUND_REGULAR_SECONDS);
    return { index, offset: index, length: ROUND_REGULAR_SECONDS, end: (index + 1) * ROUND_REGULAR_SECONDS, final: false };
  }
  const index = Math.floor((second - ROUND_REGULAR_END) / ROUND_FINAL_SECONDS);
  return {
    index,
    offset: (ROUND_ZONES.length - 1 + index) % ROUND_ZONES.length,
    length: ROUND_FINAL_SECONDS,
    end: ROUND_REGULAR_END + (index + 1) * ROUND_FINAL_SECONDS,
    final: true,
  };
}

export function getJudgeAssignedZone(judgeIndex: number, elapsed: number): ZoneId {
  return ROUND_ZONES[(judgeIndex + getRoundInterval(elapsed).offset) % ROUND_ZONES.length];
}

export function getRoundProgress(elapsed: number, state: RoundState) {
  const elapsedSeconds = state === "IDLE" ? 0 : Math.max(0, Math.min(ROUND_DURATION_SECONDS, elapsed));
  return {
    elapsedSeconds,
    percent: (elapsedSeconds * 100) / ROUND_DURATION_SECONDS,
    activeStep: roundMilestones.findLastIndex((milestone) => milestone <= elapsedSeconds),
  };
}

export function getJudgeRotationSchedule(judgeIndex: number): JudgeZoneScheduleItem[] {
  return ROUND_ZONES.map((_, index) => {
    const rotation = index + 1;
    const slot = (judgeIndex + index) % ROUND_ZONES.length;
    return {
      rotation,
      zone: ROUND_ZONES[slot],
      range: ROUND_RANGES[slot],
      startClock: `0${index * 2}:00`,
      endClock: `0${rotation * 2}:00`,
    };
  });
}

export function resolveJudgeIndex(jurorIds: string[], jurors: string[], userId: string, userName: string): number | null {
  const byID = jurorIds.flatMap((id, index) => (id && id === userId ? [index] : []));
  if (byID.length > 0) return byID.length === 1 ? byID[0] : null;
  const normalize = (value: string) => value.trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
  const name = normalize(userName);
  const matches = jurors.flatMap((judge, index) => (name && normalize(judge) === name ? [index] : []));
  return matches.length === 1 && !jurorIds[matches[0]] ? matches[0] : null;
}

export class RoundUseCase {
  constructor(readonly repo: RoundRepository) {}
}
