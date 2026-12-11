const zones = ["A", "B", "C", "D"] as const;
export const arenaCameraID = "arena-overview";

export function gantanganCameraID(number: number) {
  return `gantangan${String(number).padStart(2, "0")}`;
}

export function gantanganLabel(number: number, name?: string) {
  return name?.trim() || "G" + String(number).padStart(2, "0");
}

type PositionedCamera = { display_name?: string; id?: string; gantangan_number?: number };

export function gantanganChannels<T extends PositionedCamera>(channels: readonly T[]) {
  const slots: (T | undefined)[] = Array(24).fill(undefined);
  const legacy: T[] = [];
  for (const channel of channels) {
    if (!channel.id || channel.id === arenaCameraID) continue;
    const number = channel.gantangan_number ?? 0;
    if (Number.isInteger(number) && number >= 1 && number <= 24 && !slots[number - 1]) {
      slots[number - 1] = channel;
    } else {
      legacy.push(channel);
    }
  }
  const remaining = legacy.filter((channel) => {
    const match = /^gantangan(0[1-9]|1[0-9]|2[0-4])$/.exec(channel.id ?? "");
    if (!match || slots[Number(match[1]) - 1]) return true;
    slots[Number(match[1]) - 1] = channel;
    return false;
  });
  return slots.map((channel) => channel ?? remaining.shift());
}

export function cameraSlots(channels: readonly PositionedCamera[]) {
  const gantangan = gantanganChannels(channels);
  return zones.flatMap((zone, zoneIndex) =>
    Array.from({ length: 6 }, (_, index) => {
      const position = zoneIndex * 6 + index;
      const channel = gantangan[position]?.id;
      return {
        id: channel || "slot-" + (position + 1),
        number: position + 1,
        zone,
        attached: !!channel,
        label: gantanganLabel(position + 1, gantangan[position]?.display_name),
      };
    }),
  );
}

export type CameraSlot = ReturnType<typeof cameraSlots>[number];
