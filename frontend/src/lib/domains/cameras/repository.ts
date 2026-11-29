import { api, type Row } from "$lib/shared/api";

export interface CameraRepository {
  listChannels(): Promise<Row[]>;
  setPlayer(channelId: string, rect: Row, zoom?: number): Promise<unknown>;
  stopPlayer(channelId: string): Promise<unknown>;
}

export class DesktopCameraRepository implements CameraRepository {
  listChannels(): Promise<Row[]> {
    return api.engine<Row[]>("GET", "/api/v1/channels");
  }

  setPlayer(channelId: string, rect: Row, zoom = 1): Promise<unknown> {
    return api.player(channelId, rect, zoom);
  }

  stopPlayer(channelId: string): Promise<unknown> {
    return api.stopPlayer(channelId);
  }
}
