package model

const StartLocalEngine = "local"
const ConnectToEngine = "connect"

type StartupStatus struct {
	State   string `json:"state"`
	Message string `json:"message"`
	Log     string `json:"log,omitempty"`
	Network string `json:"network,omitempty"`
}

func (c Config) StartsLocalEngine() bool { return c.EngineMode == StartLocalEngine }
