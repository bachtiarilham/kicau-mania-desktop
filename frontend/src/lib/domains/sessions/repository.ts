import { api, type Row } from "$lib/shared/api";

export interface SessionRepository {
  listLocalSessions(): Promise<Row[]>;
  listCloudEvents(arenaId: string, query?: string): Promise<Row[]>;
  listCloudRounds(arenaId: string, eventId: string): Promise<Row[]>;
}

export class DesktopSessionRepository implements SessionRepository {
  listLocalSessions(): Promise<Row[]> {
    return api.engine<Row[]>("GET", "/api/v1/media/sessions");
  }

  listCloudEvents(arenaId: string, query = ""): Promise<Row[]> {
    return api.cloud<Row[]>(`/arenas/${encodeURIComponent(arenaId)}/events${query}`);
  }

  listCloudRounds(arenaId: string, eventId: string): Promise<Row[]> {
    return api.cloud<Row[]>(`/arenas/${encodeURIComponent(arenaId)}/events/${encodeURIComponent(eventId)}/rounds`);
  }
}
