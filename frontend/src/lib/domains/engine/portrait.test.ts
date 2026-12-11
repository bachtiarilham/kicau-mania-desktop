import { describe, it, expect } from "vitest";
import { original, portrait, position, zoomAt } from "./portrait";

describe("Kalibrasi 4:5", () => {
  const size = { width: 2304, height: 1296 };
  it("uses the same even pixel coordinates as VLC and FFmpeg", () => {
    expect(portrait(size, original)).toMatchObject({ width: 1032, height: 1290, x: 636, y: 2 });
    expect(portrait(size, { width_percent: 50, height_percent: 50, pan_x: 1, pan_y: -1 })).toMatchObject({
      width: 512,
      height: 640,
      x: 1792,
      y: 0,
    });
  });
  it("keeps every drag and zoom within the source", () => {
    for (const s of [size, { width: 1920, height: 1080 }, { width: 1080, height: 1920 }]) {
      for (const z of [1, 1.05, 2, 3.7, 8]) {
        const f = portrait(s, zoomAt(s, original, z));
        for (const p of [-3000, 0, 431, 5000]) {
          const c = portrait(s, position(s, f.units, p, p));
          expect(c.width * 5).toBe(c.height * 4);
          expect(c.x >= 0 && c.y >= 0 && c.x + c.width <= s.width && c.y + c.height <= s.height).toBe(true);
          expect(c.units).toBe(f.units);
        }
      }
    }
  });
  it("keeps the selected point when zooming", () => {
    const a = portrait(size, original),
      b = portrait(size, zoomAt(size, original, 2, 0.7, 0.25));
    expect(Math.abs(a.x + a.width * 0.7 - (b.x + b.width * 0.7))).toBeLessThanOrEqual(2);
    expect(Math.abs(a.y + a.height * 0.25 - (b.y + b.height * 0.25))).toBeLessThanOrEqual(2);
  });
});
