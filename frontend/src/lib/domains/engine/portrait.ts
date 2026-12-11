import type { CropPercent } from "./arena-settings";

export type Size = { width: number; height: number };
export const original: CropPercent = { width_percent: 100, height_percent: 100, pan_x: 0, pan_y: 0 };
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function portrait(size: Size, crop: CropPercent) {
  const { width: w, height: h } = size;
  const units = Math.max(
    1,
    Math.floor(Math.min((w * crop.width_percent) / 800, (h * crop.height_percent) / 1000) + 1e-8),
  );
  const maxUnits = Math.max(1, Math.floor(Math.min(w / 8, h / 10)));
  const width = units * 8,
    height = units * 10;
  const x = 2 * Math.floor(((w - width) * (1 + (crop.pan_x ?? 0))) / 4);
  const y = 2 * Math.floor(((h - height) * (1 + (crop.pan_y ?? 0))) / 4);
  return { width, height, x, y, zoom: maxUnits / units, units, maxUnits };
}

export function position(size: Size, units: number, left: number, top: number): CropPercent {
  const width = units * 8,
    height = units * 10;
  const pan = (start: number, free: number) => (free > 0 ? clamp((2 * start) / free - 1, -1, 1) : 0);
  return {
    width_percent: (100 * width) / size.width,
    height_percent: (100 * height) / size.height,
    pan_x: pan(left, size.width - width),
    pan_y: pan(top, size.height - height),
  };
}

export function zoomAt(
  size: Size,
  crop: CropPercent,
  zoom: number,
  anchorX = 0.5,
  anchorY = 0.5,
): CropPercent {
  const frame = portrait(size, crop);
  const units = clamp(Math.round(frame.maxUnits / clamp(zoom, 1, frame.maxUnits)), 1, frame.maxUnits);
  const dx = frame.width - units * 8,
    dy = frame.height - units * 10;
  return position(size, units, frame.x + dx * anchorX, frame.y + dy * anchorY);
}
