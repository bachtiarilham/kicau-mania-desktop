import { api, type Row } from "$lib/shared/api";

export interface RecordingRepository {
  listLocal(query?: string): Promise<Row[]>;
  listCloud(arenaId: string, query?: string): Promise<Row[]>;
  upload(id: string): Promise<unknown>;
  deleteLocal(id: string): Promise<unknown>;
  play(id: string, rect: Row): Promise<unknown>;
  exportFile(id: string, filename?: string): Promise<string>;
}

export class DesktopRecordingRepository implements RecordingRepository {
  listLocal(query = ""): Promise<Row[]> {
    return api.engine<Row[]>("GET", `/api/v1/recordings${query}`);
  }

  listCloud(arenaId: string, query = ""): Promise<Row[]> {
    return api.cloud<Row[]>(`/arenas/${encodeURIComponent(arenaId)}/recordings${query}`);
  }

  upload(id: string): Promise<unknown> {
    return api.engine("POST", `/api/v1/recordings/${encodeURIComponent(id)}/upload`, {});
  }

  deleteLocal(id: string): Promise<unknown> {
    return api.engine("DELETE", `/api/v1/recordings/${encodeURIComponent(id)}`);
  }

  play(id: string, rect: Row): Promise<unknown> {
    return api.playRecording(id, rect);
  }

  exportFile(id: string, filename = ""): Promise<string> {
    return api.export(id, filename);
  }
}
