import { afterEach, describe, expect, it, vi } from "vitest";

const transport = vi.hoisted(() => ({
  engine: vi.fn(),
  uploadLiveAd: vi.fn(),
  on: vi.fn(),
}));
vi.mock("$lib/shared/api", () => ({
  api: transport,
  message: (error: Error) => error.message,
}));

import { livestream } from "./handler.svelte";

const initial = {
  revision: 1,
  arena_name: "Arena Uji",
  ads: [{ id: "first", name: "Pertama.mp4" }],
};

afterEach(async () => {
  await livestream.loadPlaylist("");
  vi.resetAllMocks();
});

describe("operator playlist", () => {
  it("retains upload progress while the playlist page is reopened", async () => {
    transport.engine.mockResolvedValue(initial);
    await livestream.loadPlaylist("123");
    let progress!: (value: unknown) => void;
    const unsubscribe = vi.fn();
    transport.on.mockImplementation((_event, callback) => {
      progress = callback;
      return unsubscribe;
    });
    let finish!: (playlist: unknown) => void;
    transport.uploadLiveAd.mockImplementation(() => new Promise(resolve => { finish = resolve; }));

    const uploading = livestream.upload();
    progress(37);
    await livestream.loadPlaylist("123");
    expect(livestream.uploading).toBe(true);
    expect(livestream.uploadPercent).toBe(37);
    const uploaded = { ...initial, revision: 2, ads: [...initial.ads, { id: "next", name: "Kedua.mp4" }] };
    finish(uploaded);
    await uploading;

    expect(livestream.playlist?.ads).toEqual(uploaded.ads);
    expect(livestream.uploading).toBe(false);
    expect(livestream.uploadResult).toContain("berhasil");
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("reloads the playlist after a concurrent change", async () => {
    transport.engine.mockResolvedValueOnce(initial);
    await livestream.loadPlaylist("123");
    const concurrent = { ...initial, revision: 5 };
    transport.engine
      .mockRejectedValueOnce(Error("Conflict (409)"))
      .mockResolvedValueOnce(concurrent);
    await livestream.remove("first");

    expect(transport.engine).toHaveBeenCalledWith("POST", "/api/v1/desktop/livestream/ads/edit", {
      revision: 1, ids: [],
    });
    expect(livestream.playlist?.revision).toBe(5);
    expect(livestream.playlistError).toContain("sesi lain");
  });
});
