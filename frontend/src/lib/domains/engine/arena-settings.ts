export const arenaSettingsEndpoint = "/api/v1/setup/arena";

export type CropPercent = {
  pan_x?: number;
  pan_y?: number;
  width_percent: number;
  height_percent: number;
};

export type ArenaCamera = {
  id: string;
  ip: string;
  source: string;
  display_name?: string;
  gantangan_number?: number;
  calibration?: CropPercent;
};

type PublicStream = {
  channel_id: string;
  host: string;
  username: string;
  password?: string;
  has_password: boolean;
};

export type ArenaSettings = {
  public_streams?: PublicStream[];
  server_ip: string;
  judge_ips: string[];
  nvr_ip: string;
  gateway: string;
  channels: ArenaCamera[];
  revision: string;
  active_revision?: string;
  apply_state?: "ACTIVE" | "PENDING" | "APPLYING" | "FAILED";
  apply_error?: string;
  recordings_dir: string;
  effective_recordings_dir: string;
};
