package model

const DefaultLiveCacheMS = 300

type Config struct {
	EngineMode      string `json:"engine_mode,omitempty"`
	EngineDirectory string `json:"engine_directory,omitempty"`
	LocalURL        string `json:"local_url"`
	RTSPBase        string `json:"rtsp_base"`
	CloudURL        string `json:"cloud_url"`
	VLC             string `json:"vlc"`
	LiveCacheMS     int    `json:"live_cache_ms"`
	RecordingsDir   string `json:"recordings_dir,omitempty"`
}
