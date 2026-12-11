package repository

import (
	"errors"
	"net"
	"os"
	"strconv"

	"kicau.desktop/cctv/internal/config/model"
)

const desktopConfigFile = "desktop.json"

func (s *Store) InstalledRole() (string, error) {
	cfg := Default()
	if err := s.Load(desktopConfigFile, &cfg, false); err != nil {
		if os.IsNotExist(err) {
			return "new", nil
		}
		return "", err
	}
	if err := Validate(cfg); err != nil {
		return "", err
	}
	if cfg.EngineMode == "" {
		return "legacy", nil
	}
	return cfg.EngineMode, nil
}

type InstallSettings struct {
	Mode, Host, APIPort, RTSPPort, Directory string
}

func (s *Store) InstallConfig(input InstallSettings, save bool) error {
	cfg := Default()
	err := s.Load(desktopConfigFile, &cfg, false)
	if err != nil && !os.IsNotExist(err) {
		return err
	}
	if err == nil && cfg.EngineMode != "" {
		return Validate(cfg)
	}
	if input.Mode == "preserve" && err == nil {
		if err := Validate(cfg); err != nil {
			return err
		}
		if !save {
			return nil
		}
		cfg.EngineMode = model.ConnectToEngine
		return s.Save(desktopConfigFile, cfg, false)
	}
	if input.Mode != model.StartLocalEngine && input.Mode != model.ConnectToEngine {
		return errors.New("Pilih Server Arena atau PC Juri.")
	}
	for _, raw := range []string{input.APIPort, input.RTSPPort} {
		port, err := strconv.ParseUint(raw, 10, 16)
		if err != nil || port == 0 || strconv.FormatUint(port, 10) != raw {
			return errors.New("Masukkan port API dan RTSP antara 1 dan 65535.")
		}
	}
	ip := net.ParseIP(input.Host)
	if input.Mode == model.StartLocalEngine {
		ip = net.ParseIP("127.0.0.1")
	} else if ip == nil || ip.To4() == nil || !ip.IsPrivate() {
		return errors.New("Masukkan IPv4 jaringan lokal server arena.")
	}
	cfg.EngineMode = input.Mode
	cfg.LocalURL = "http://" + net.JoinHostPort(ip.String(), input.APIPort)
	cfg.RTSPBase = "rtsp://" + net.JoinHostPort(ip.String(), input.RTSPPort)
	cfg.EngineDirectory = ""
	if cfg.StartsLocalEngine() {
		cfg.EngineDirectory = input.Directory
	}
	if err := Validate(cfg); err != nil {
		return err
	}
	if !save {
		return nil
	}
	if os.IsNotExist(err) {
		cfg.VLC = ""
	}
	return s.Save(desktopConfigFile, cfg, false)
}
