import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "$lib/shared/api";
import { cameraSlots } from "$lib/domains/cameras/components/camera-slots";
import { auth } from "$lib/domains/auth/handler.svelte";
import { engine } from "$lib/domains/engine/handler.svelte";
import { getJudgeAssignedZone, getJudgeRotationSchedule, getRoundInterval, getRoundProgress, roundStore } from "./handler.svelte";
import { resolveJudgeIndex, resolveMonitorJudges } from "./usecase";
import { playZoneWarningSound } from "./zone-warning-sound";

const round = {
  arenaId: "arena-1", eventId: "event-1", roundId: "round-1", eventName: "Piala Umi Kasum",
  sessionName: "Sesi 1", startTime: "13:00", endTime: "13:20",
  arenaName: "Arena Utama", eventDate: "2026-11-28", roundNumber: 1,
  jurors: ["Juri 1", "Juri 2", "Juri 3", "Juri 4"], jurorIds: ["1", "2", "3", "4"], participants: [],
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
  roundStore.setCloudRound(round);
  auth.login("operator", "operator@example.test", "Operator", "10", round.arenaId);
  vi.spyOn(engine, "active", "get").mockReturnValue(true);
  vi.spyOn(api, "roundAction").mockResolvedValue(undefined);
});

afterEach(() => {
  roundStore.resetRound();
  auth.logout();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("official round timetable", () => {
  it("fills by elapsed time and preserves the actual progress on early stop", () => {
    expect(getRoundProgress(0, "IDLE")).toEqual({ activeStep: 0, percent: 0, elapsedSeconds: 0 });
    expect(getRoundProgress(60, "RUNNING")).toEqual({ activeStep: 0, percent: 10, elapsedSeconds: 60 });
    expect(getRoundProgress(120, "RUNNING")).toEqual({ activeStep: 1, percent: 20, elapsedSeconds: 120 });
    expect(getRoundProgress(510, "RUNNING")).toEqual({ activeStep: 4, percent: 85, elapsedSeconds: 510 });
    expect(getRoundProgress(600, "RUNNING")).toEqual({ activeStep: 5, percent: 100, elapsedSeconds: 600 });
    expect(getRoundProgress(240, "FINISHED")).toEqual({ activeStep: 2, percent: 40, elapsedSeconds: 240 });
  });
  it("keeps sparse camera bindings in their slots and excludes the arena camera", () => {
    const slots = cameraSlots([{ id: "gantangan24" }, { id: "arena-overview" }, { id: "gantangan03" }]);
    expect(slots).toHaveLength(24);
    expect(slots[0].attached).toBe(false);
    expect(slots[2]).toMatchObject({ id: "gantangan03", zone: "A" });
    expect(slots[23]).toMatchObject({ id: "gantangan24", zone: "D" });
    expect(slots.filter((slot) => slot.attached)).toHaveLength(2);
  });
  it("uses saved placements for cameras moved between zones and keeps legacy slots", () => {
    const slots = cameraSlots([
      { id: "gantangan01", gantangan_number: 19, display_name: " VIP 01 " },
      { id: "gantangan19", gantangan_number: 1 },
      { id: "gantangan03" },
      { id: "legacy-camera" },
      { id: "arena-overview" },
    ]);
    expect(slots[0]).toMatchObject({ id: "gantangan19", zone: "A", number: 1 });
    expect(slots[1]).toMatchObject({ id: "legacy-camera", zone: "A", number: 2 });
    expect(slots[2]).toMatchObject({ id: "gantangan03", zone: "A", number: 3 });
    expect(slots[0].label).toBe("G01");
    expect(slots[18]).toMatchObject({ label: "VIP 01", id: "gantangan01", zone: "D", number: 19 });
    expect(slots.filter((slot) => slot.attached)).toHaveLength(4);
  });

  it.each([
    [0, "ABCD", 120], [120, "BCDA", 240], [240, "CDAB", 360], [360, "DABC", 480],
    [480, "DABC", 510], [510, "ABCD", 540], [540, "BCDA", 570], [570, "CDAB", 600],
  ])("assigns four distinct zones at elapsed second %i", (second, matrix, end) => {
    for (const elapsed of [second, end - 1]) {
      expect(Array.from({ length: 4 }, (_, index) => getJudgeAssignedZone(index, elapsed)).join("")).toBe(matrix);
      expect(getRoundInterval(elapsed).end).toBe(end);
    }
  });

  it("checks zones at the end of their regular rotation and freezes at ten minutes", async () => {
    const call = vi.spyOn(api, "engine").mockResolvedValue({ ...round, state: "RUNNING", elapsedMs: 0 });
    await roundStore.startRound();
    expect(call).toHaveBeenCalledWith(
      "POST", "/api/v1/local/round/start",
      expect.objectContaining({ roundId: round.roundId, startTime: "13:00", endTime: "13:20" }),
    );
    expect(roundStore.roundRemainingSeconds).toBe(600);
    expect(roundStore.rotationRemainingSeconds).toBe(120);
    vi.advanceTimersByTime(119_900);
    expect(roundStore.isJudgeZoneChecked(round.roundId, 0, "A")).toBe(false);
    vi.advanceTimersByTime(100);
    expect(roundStore.isJudgeZoneChecked(round.roundId, 0, "A")).toBe(true);
    expect(roundStore.isJudgeZoneChecked(round.roundId, 0, "B")).toBe(false);
    vi.advanceTimersByTime(359_000);
    expect(roundStore.zoneRemainingSeconds).toBe(31);
    vi.advanceTimersByTime(1000);
    expect(roundStore.intervalLabel).toBe("Putaran akhir 1/4");
    expect(roundStore.rotationRemainingSeconds).toBe(30);
    for (let judge = 0; judge < 4; judge++) {
      expect(getJudgeRotationSchedule(judge).every(({ zone }) => roundStore.isJudgeZoneChecked(round.roundId, judge, zone))).toBe(true);
    }
    vi.advanceTimersByTime(180_000);
    expect(roundStore.roundRemainingSeconds).toBe(0);
    expect(roundStore.rotationRemainingSeconds).toBe(0);
    expect(roundStore.timeUpDialog).toBe(true);
    expect(roundStore.judgeRoundActive).toBe(false);
    call.mockResolvedValue({ ...round, state: "FINISHED", elapsedMs: 600_000 });
    expect(await roundStore.stopRound()).toBe(true);
    expect(roundStore.timeUpDialog).toBe(false);
  });

  it("uses the arena snapshot to recover after reconnect and freezes on operator stop", async () => {
    auth.login("juri", "judge@example.test", "Nama berbeda dari jadwal", "2", round.arenaId);
    const call = vi.spyOn(api, "engine");
    call.mockResolvedValue({ ...round, state: "RUNNING", runId: "test", elapsedMs: 120_200 });
    const stopFollowing = roundStore.followArena(round.arenaId);
    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(roundStore.judgeIndex).toBe(1);
      expect(roundStore.startTime).toBe("13:00");
      expect(roundStore.endTime).toBe("13:20");
      expect(getJudgeAssignedZone(1, roundStore.elapsedSeconds)).toBe("C");
      call.mockRejectedValue(new Error("offline"));
      await vi.advanceTimersByTimeAsync(1000);
      expect(roundStore.syncError).toContain("offline");
      call.mockResolvedValue({ ...round, state: "RUNNING", elapsedMs: 540_250 });
      await vi.advanceTimersByTimeAsync(1000);
      expect(roundStore.syncError).toBe("");
      expect(roundStore.intervalLabel).toBe("Putaran akhir 3/4");
      expect(roundStore.isJudgeZoneChecked(round.roundId, 1, "B")).toBe(true);
      call.mockResolvedValue({ ...round, state: "FINISHED", elapsedMs: 545_200 });
      await vi.advanceTimersByTimeAsync(2500);
      expect(roundStore.state).toBe("FINISHED");
      expect(roundStore.elapsedSeconds).toBe(545);
    } finally {
      stopFollowing();
    }
  });

  it("warns judges before an actual zone change using the synced round clock", async () => {
    auth.login("juri", "judge@example.test", "Juri 1", "1", round.arenaId);
    const snapshot = { ...round, state: "RUNNING", runId: "zone-warning", elapsedMs: 109_000 };
    const call = vi.spyOn(api, "engine").mockResolvedValue(snapshot);
    const stopFollowing = roundStore.followArena(round.arenaId);
    const sync = async (second: number) => {
      call.mockResolvedValue({ ...snapshot, elapsedMs: second * 1000 });
      await vi.advanceTimersByTimeAsync(1000);
    };

    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(roundStore.judgeZone).toBe("A");
      expect(roundStore.zoneRemainingSeconds).toBe(11);
      expect(roundStore.judgeZoneWarning).toBeNull();

      await sync(110);
      expect(roundStore.judgeZoneWarning).toEqual({ zone: "B", seconds: 10 });
      await sync(119);
      expect(roundStore.judgeZoneWarning).toEqual({ zone: "B", seconds: 1 });
      await sync(120);
      expect(roundStore.judgeZone).toBe("B");
      expect(roundStore.zoneRemainingSeconds).toBe(120);
      expect(roundStore.judgeZoneWarning).toBeNull();

      await sync(479);
      expect(roundStore.judgeZone).toBe("D");
      expect(roundStore.zoneRemainingSeconds).toBe(31);
      await sync(480);
      expect(roundStore.judgeZone).toBe("D");
      expect(roundStore.zoneRemainingSeconds).toBe(30);
      expect(roundStore.judgeZoneWarning).toBeNull();
      await sync(500);
      expect(roundStore.judgeZoneWarning).toEqual({ zone: "A", seconds: 10 });
      await sync(510);
      expect(roundStore.judgeZone).toBe("A");
      expect(roundStore.zoneRemainingSeconds).toBe(30);
      expect(roundStore.judgeZoneWarning).toBeNull();

      await sync(590);
      expect(roundStore.judgeZone).toBe("C");
      expect(roundStore.zoneRemainingSeconds).toBe(10);
      expect(roundStore.judgeZoneWarning).toBeNull();
      await sync(600);
      expect(roundStore.judgeZone).toBeNull();
      expect(roundStore.zoneRemainingSeconds).toBe(0);
      expect(roundStore.judgeZoneWarning).toBeNull();
    } finally {
      stopFollowing();
    }
  });

  it("only enables the judge timer for an assignment in the current round", async () => {
    auth.login("juri", "judge@example.test", "Juri 2", "99", round.arenaId);
    const call = vi.spyOn(api, "engine").mockResolvedValue({
      ...round, state: "RUNNING", runId: "first-run", elapsedMs: 120_000,
    });
    const stopFollowing = roundStore.followArena(round.arenaId);
    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(roundStore.judgeRoundActive).toBe(true);
      expect(roundStore.judgeHasRoundAssignment).toBe(false);
      call.mockResolvedValue({
        ...round, roundId: "round-2", jurorIds: ["1", "99"],
        state: "RUNNING", runId: "second-run", elapsedMs: 30_000,
      });
      await vi.advanceTimersByTimeAsync(1000);
      expect(roundStore.judgeHasRoundAssignment).toBe(true);
      expect(roundStore.roundRemainingSeconds).toBe(570);
      call.mockResolvedValue({
        ...round, roundId: "round-3", state: "RUNNING", runId: "third-run", elapsedMs: 0,
      });
      await vi.advanceTimersByTimeAsync(1000);
      expect(roundStore.judgeHasRoundAssignment).toBe(false);
    } finally {
      stopFollowing();
    }
  });

  it("lets a globally scoped judge open the initial zone and report fresh displayed videos", async () => {
    auth.login("juri", "judge@example.test", "Juri 1", "1");
    const preparing = { ...round, participants: null, state: "PREPARING", runId: "video-run", elapsedMs: 0 };
    const call = vi.spyOn(api, "engine").mockResolvedValue(preparing);
    const previous = { channels: engine.channels, connected: engine.connected, playerStatus: engine.playerStatus };
    engine.connected = true;
    engine.channels = [{ id: "gantangan01" }, { id: "gantangan02" }, { id: "gantangan07" }];
    const playing = { state: "PLAYING", displayed: 10, observedAt: performance.now() - 100 };
    engine.playerStatus = { gantangan01: playing, gantangan02: playing };
    const stopFollowing = roundStore.followArena(auth.arenaId);
    const readyReport = { runId: "video-run", slot: 0 };

    try {
      await vi.advanceTimersByTimeAsync(0);
      expect(roundStore.judgeZone).toBe("A");
      expect(roundStore.zoneRemainingSeconds).toBe(120);
      expect(roundStore.judgeRoundActive).toBe(false);
      expect(call).toHaveBeenLastCalledWith("POST", "/api/v1/local/round/ready", { ...readyReport, ready: false });

      const fresh = { ...playing, observedAt: performance.now() };
      engine.playerStatus = { gantangan01: fresh, gantangan02: { ...fresh, displayed: 0, decoded: 10 } };
      await vi.advanceTimersByTimeAsync(1000);
      expect(call).toHaveBeenLastCalledWith("POST", "/api/v1/local/round/ready", { ...readyReport, ready: false });
      expect(roundStore.judgeVideoNotice).toBe("Menunggu video · G02");

      engine.playerStatus.gantangan02 = fresh;
      call.mockResolvedValueOnce(preparing).mockResolvedValueOnce({ ...preparing, state: "RUNNING" });
      await vi.advanceTimersByTimeAsync(1000);
      expect(call).toHaveBeenLastCalledWith("POST", "/api/v1/local/round/ready", { ...readyReport, ready: true });
      expect(roundStore.judgeRoundActive).toBe(true);
      expect(roundStore.judgeVideoNotice).toBe("");
      expect(roundStore.judgeZone).toBe("A");
      expect(roundStore.zoneRemainingSeconds).toBe(120);
    } finally {
      stopFollowing();
      Object.assign(engine, previous);
    }
  });

  it("leaves Cloud running after an early stop and restarts the clock", async () => {
    const call = vi.spyOn(api, "engine");
    call.mockResolvedValue({ ...round, state: "RUNNING", elapsedMs: 0 });
    await roundStore.startRound();
    call.mockResolvedValue({ ...round, state: "INCOMPLETE", elapsedMs: 120_000 });
    expect(await roundStore.stopRound()).toBe(true);
    expect(roundStore.state).toBe("INCOMPLETE");
    expect(api.roundAction).toHaveBeenCalledTimes(1);
    call.mockResolvedValue({ ...round, state: "RUNNING", elapsedMs: 0 });
    await roundStore.startRound();
    expect(roundStore.state).toBe("RUNNING");
    expect(roundStore.roundRemainingSeconds).toBe(600);
    expect(api.roundAction).toHaveBeenCalledTimes(1);
  });

  it("refreshes the selected round and its clock without restarting the rotation", async () => {
    const call = vi.spyOn(api, "engine").mockResolvedValue({ ...round, state: "RUNNING", elapsedMs: 120_000, runId: "attempt" });
    await roundStore.recoverOperatorRound(round.arenaId, true);
    expect(roundStore.judgeRoundActive).toBe(true);
    roundStore.setCloudRound({ ...round, jurors: ["Juri baru"] });
    expect(roundStore.jurors).toEqual(["Juri baru"]);
    expect(roundStore.elapsedSeconds).toBe(120);

    call.mockResolvedValue({ ...round, state: "RUNNING", elapsedMs: 119_900, runId: "attempt" });
    await roundStore.recoverOperatorRound(round.arenaId, true);
    expect(roundStore.elapsedSeconds).toBe(120);
    expect(roundStore.isJudgeZoneChecked(round.roundId, 0, "A")).toBe(true);

    call.mockResolvedValue({ ...round, state: "FINISHED", elapsedMs: 600_000, runId: "attempt" });
    await roundStore.recoverOperatorRound(round.arenaId, true);
    expect(roundStore.state).toBe("FINISHED");
    expect(roundStore.judgeRoundActive).toBe(false);
  });

  it("retains the operator's inspection checklist and clears the round when changing events", () => {
    roundStore.setAllGantanganChecks(round.roundId, [1, 2], true);
    roundStore.toggleGantanganCheck(round.roundId, 1);
    expect(roundStore.isGantanganChecked(round.roundId, 1)).toBe(false);
    expect(roundStore.isGantanganChecked(round.roundId, 2)).toBe(true);
    roundStore.selectCloudEvent(round.eventId, "Updated");
    expect(roundStore.roundId).toBe(round.roundId);
    roundStore.selectCloudEvent("event-2", "Next event");
    expect(roundStore.roundId).toBe("");
    expect(roundStore.jurors).toEqual([]);
  });

  it("plays a two-tone Web Audio chime for the 10-second zone warning and safely no-ops without AudioContext", () => {
    try {
      vi.stubGlobal("AudioContext", undefined);
      vi.stubGlobal("webkitAudioContext", undefined);
      expect(playZoneWarningSound()).toBe(false);

      const oscillators: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
      class MockAudioContext {
        state = "running";
        currentTime = 1;
        destination = {};
        resume = vi.fn().mockResolvedValue(undefined);
        close = vi.fn().mockResolvedValue(undefined);
        createOscillator() {
          const osc = {
            type: "sine",
            frequency: { setValueAtTime: vi.fn() },
            connect: vi.fn(),
            start: vi.fn(),
            stop: vi.fn(),
          };
          oscillators.push(osc);
          return osc;
        }
        createGain() {
          return {
            gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
            connect: vi.fn(),
          };
        }
      }
      vi.stubGlobal("AudioContext", MockAudioContext);
      expect(playZoneWarningSound()).toBe(true);
      expect(oscillators).toHaveLength(2);
      expect(oscillators[0].start).toHaveBeenCalledTimes(1);
      expect(oscillators[1].start).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("monitor judges from Cloud", () => {
  it("uses monitor slots and preserves an empty slot before an assigned monitor", () => {
    const assignment = resolveMonitorJudges({
      field_judge_1: "Dedi",
      head_judge_name: "Eko",
      monitor_judge_1: " Rudi Junior ",
      monitor_judge_3: "Bayu",
    }, [
      { judge_name: "Dedi", judge_user_id: "10" },
      { judge_name: "Eko", judge_user_id: "11" },
      { judge_name: "rudi   junior", judge_user_id: "12" },
      { judge_name: "Bayu", judge_user_id: "13" },
    ]);
    expect(assignment).toEqual({
      jurors: ["Rudi Junior", "", "Bayu", ""],
      jurorIds: ["12", "", "13", ""],
    });
    expect(resolveJudgeIndex(assignment.jurorIds, assignment.jurors, "13", "Bayu")).toBe(2);
    expect(resolveJudgeIndex(assignment.jurorIds, assignment.jurors, "10", "Dedi")).toBeNull();
  });

  it("shows a monitor saved on the round even without a matching roster entry", () => {
    expect(resolveMonitorJudges({ monitor_judge_2: "Rudi" }, [{ judge_name: "Dedi", judge_user_id: "10" }])).toEqual({
      jurors: ["", "Rudi", "", ""],
      jurorIds: ["", "", "", ""],
    });
  });

  it("leaves monitor rotation unassigned when the round only has field judges", () => {
    expect(resolveMonitorJudges({ field_judge_1: "Dedi" }, [{ judge_name: "Dedi", judge_user_id: "10" }])).toEqual({
      jurors: [],
      jurorIds: [],
    });
  });
});
