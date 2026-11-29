import type { Row } from "$lib/shared/api";
import { arenaCameraID } from "$lib/domains/cameras/components/camera-slots";
import type { Relay, Restream } from "./model";
import type { EngineRepository } from "./repository";

export function buildPublicRestreams(channels: Row[], publicTargets: string[]): Restream[] {
  return channels.flatMap(({ id }) => {
    const target = `public-${id}`;
    return typeof id === "string" && id !== arenaCameraID && publicTargets.includes(target)
      ? [{ channel_id: id, target }]
      : [];
  });
}

export function resolvePublicRelayStatus(params: {
  active: boolean;
  connected: boolean;
  session: Row | null;
  publicRelays: Relay[] | null;
}): string | null {
  const { active, connected, session, publicRelays } = params;
  if (active && session?.public_broadcast) {
    if (session.public_broadcast_state === "FAILED") return "Siaran publik gagal disiapkan. Sesi lokal tetap berjalan.";
    if (session.public_broadcast_state !== "PUBLISHING") return "Menyiapkan siaran publik…";
    if (!publicRelays) return "Status relay publik belum tersedia";
    const activeCount = publicRelays.filter(({ target, state }) => target.startsWith("live-") && state === "RUNNING").length;
    const count = session.channels.filter((id: string) => id !== arenaCameraID).length;
    return `Relay publik ${activeCount}/${count} aktif`;
  }
  if (!active || !Array.isArray(session?.restreams)) return null;
  const expected = (session.restreams as Restream[]).filter(({ channel_id, target }) => target === `public-${channel_id}`);
  if (!expected.length) return null;
  if (!connected || !publicRelays) return "Status relay publik belum tersedia";
  const running = expected.filter(({ channel_id, target }) =>
    publicRelays.some((relay) => relay.channel_id === channel_id && relay.target === target && relay.state === "RUNNING"),
  ).length;
  return `Relay publik ${running}/${expected.length} aktif`;
}

export class EngineUseCase {
  constructor(readonly repo: EngineRepository) {}
}
