package repository

import (
	"os"
	"path/filepath"
	"testing"
)

func TestInstallerConfiguresJudgeWithoutNetwork(t *testing.T) {
	s := &Store{Dir: t.TempDir()}
	if role, err := s.InstalledRole(); err != nil || role != "new" {
		t.Fatalf("role=%s err=%v", role, err)
	}
	input := InstallSettings{Mode: "connect", Host: "192.168.1.80", APIPort: "8090", RTSPPort: "8554"}
	if err := s.InstallConfig(input, false); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(s.Dir, desktopConfigFile)); !os.IsNotExist(err) {
		t.Fatal("preflight modified desktop settings")
	}
	if err := s.InstallConfig(input, true); err != nil {
		t.Fatal(err)
	}
	cfg := Default()
	if err := s.Load(desktopConfigFile, &cfg, false); err != nil {
		t.Fatal(err)
	}
	if cfg.LocalURL != "http://192.168.1.80:8090" || cfg.RTSPBase != "rtsp://192.168.1.80:8554" || cfg.StartsLocalEngine() {
		t.Fatalf("config %+v", cfg)
	}
	if err := s.InstallConfig(InstallSettings{Mode: "local", APIPort: "8091", RTSPPort: "8555"}, true); err != nil {
		t.Fatal(err)
	}
	if role, err := s.InstalledRole(); err != nil || role != "connect" {
		t.Fatalf("upgrade changed judge role: %s %v", role, err)
	}
}

func TestInstallerPreservesLegacyLoopback(t *testing.T) {
	s := &Store{Dir: t.TempDir()}
	old := Default()
	old.LocalURL = "http://localhost:8099"
	old.RTSPBase = "rtsp://localhost:8560"
	if err := s.Save(desktopConfigFile, old, false); err != nil {
		t.Fatal(err)
	}
	if err := s.InstallConfig(InstallSettings{Mode: "preserve"}, true); err != nil {
		t.Fatal(err)
	}
	cfg := Default()
	if err := s.Load(desktopConfigFile, &cfg, false); err != nil {
		t.Fatal(err)
	}
	if cfg.LocalURL != old.LocalURL || cfg.RTSPBase != old.RTSPBase || cfg.StartsLocalEngine() {
		t.Fatalf("config %+v", cfg)
	}
}

func TestInstallerSelectsExistingServerDirectory(t *testing.T) {
	s := &Store{Dir: t.TempDir()}
	old := Default()
	old.LocalURL = "http://192.168.1.79:8090"
	if err := s.Save(desktopConfigFile, old, false); err != nil {
		t.Fatal(err)
	}
	folder := t.TempDir()
	if err := s.InstallConfig(InstallSettings{Mode: "local", APIPort: "8090", RTSPPort: "8554", Directory: folder}, true); err != nil {
		t.Fatal(err)
	}
	cfg := Default()
	if err := s.Load(desktopConfigFile, &cfg, false); err != nil {
		t.Fatal(err)
	}
	if !cfg.StartsLocalEngine() || cfg.EngineDirectory != folder || cfg.CloudURL != old.CloudURL || cfg.LocalURL != "http://127.0.0.1:8090" {
		t.Fatalf("config %+v", cfg)
	}
}
