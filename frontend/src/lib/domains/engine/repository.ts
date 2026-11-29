import { api, type Row } from "$lib/shared/api";
import type { Relay } from "./model";

export interface EngineRepository {
  bootstrap(): Promise<{ networks?: Row[] }>;
  getConfiguration(): Promise<Row>;
  getStatus(): Promise<Row>;
  getChannels(): Promise<Row[]>;
  getPairing(): Promise<Row>;
  getRestreams(): Promise<Relay[]>;
  startSession(payload: Record<string, unknown>): Promise<unknown>;
  stopSession(id: string, body: Record<string, unknown>): Promise<unknown>;
  subscribe(event: string, cb: (value: any) => void): () => void;
}

export class DesktopEngineRepository implements EngineRepository {
  bootstrap(): Promise<{ networks?: Row[] }> {
    return api.bootstrap();
  }

  getConfiguration(): Promise<Row> {
    return api.engine<Row>("GET", "/api/v1/setup/configuration");
  }

  getStatus(): Promise<Row> {
    return api.engine<Row>("GET", "/api/v1/local/status");
  }

  getChannels(): Promise<Row[]> {
    return api.engine<Row[]>("GET", "/api/v1/channels");
  }

  getPairing(): Promise<Row> {
    return api.engine<Row>("GET", "/api/v1/desktop/cloud");
  }

  getRestreams(): Promise<Relay[]> {
    return api.engine<Relay[]>("GET", "/api/v1/restreams");
  }

  startSession(payload: Record<string, unknown>): Promise<unknown> {
    return api.engine("POST", "/api/v1/media/sessions", payload);
  }

  stopSession(id: string, body: Record<string, unknown>): Promise<unknown> {
    return api.engine("POST", `/api/v1/media/sessions/${id}/stop`, body);
  }

  subscribe(event: string, cb: (value: any) => void): () => void {
    return api.on(event, cb);
  }
}
