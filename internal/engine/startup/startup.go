package startup

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"

	"strconv"
	"sync"
	"time"

	"kicau.desktop/cctv/internal/config/model"
)

type Manager struct {
	mu     sync.RWMutex
	status model.StartupStatus
}

func (m *Manager) Status() model.StartupStatus {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.status
}

func (m *Manager) set(state, message, log string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.status = model.StartupStatus{State: state, Message: message, Log: log}
}

func (m *Manager) Run(ctx context.Context, cfg model.Config, appData, packageDir string) {
	m.set("checking", "Memeriksa koneksi Local App…", "")
	if cfg.StartsLocalEngine() {
		m.start(ctx, cfg, appData, packageDir)
	}
	for ctx.Err() == nil {
		if response, ok := probeLocalApp(ctx, cfg.LocalURL); ok {
			network := ""
			if cfg.StartsLocalEngine() {
				network = checkArenaNetwork(ctx, cfg.RTSPBase, response.Data.APIURLs)
			}
			m.mu.Lock()
			m.status = model.StartupStatus{State: "connected", Message: "Local App terhubung.", Log: m.status.Log, Network: network}
			m.mu.Unlock()
		} else if state := m.Status().State; state != "failed" {
			message := "Local App tidak dapat dijangkau di " + cfg.LocalURL + "."
			if !cfg.StartsLocalEngine() {
				message += " Jika alamat dan jaringan sudah benar, minta IT cabang memeriksa akses firewall Server Arena."
			}
			m.set("offline", message, m.Status().Log)
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(3 * time.Second):
		}
	}
}

func (m *Manager) start(ctx context.Context, cfg model.Config, appData, packageDir string) {
	fail := func(err error, log string) {
		if ctx.Err() == nil {
			m.set("failed", err.Error(), log)
		}
	}
	if localAppResponds(ctx, cfg.LocalURL) {
		return
	}
	endpoint, err := url.Parse(cfg.LocalURL)
	if err != nil {
		fail(err, "")
		return
	}
	port := endpoint.Port()
	if port == "" {
		port = "80"
	}
	if v, err := strconv.ParseUint(port, 10, 16); err == nil {
		port = strconv.FormatUint(v, 10)
	}
	m.set("starting", "Menyiapkan Local App…", "")
	unlock, err := acquireStartupLock(ctx, port)
	if err != nil {
		fail(err, "")
		return
	}
	defer unlock()
	if localAppResponds(ctx, cfg.LocalURL) {
		return
	}
	socket, err := (&net.Dialer{Timeout: time.Second}).DialContext(ctx, "tcp", net.JoinHostPort(endpoint.Hostname(), port))
	if err == nil {
		socket.Close()
		fail(fmt.Errorf("Port API %s sedang dipakai layanan lain atau Local App belum merespons.", port), "")
		return
	}
	if ctx.Err() != nil {
		return
	}
	spec, err := prepare(cfg, appData, packageDir)
	if err != nil {
		fail(err, "")
		return
	}
	rtspListener, err := net.Listen("tcp", spec.rtspAddress)
	if err != nil {
		fail(fmt.Errorf("Local App tidak dapat membuka alamat RTSP %s. Periksa port dan alamat di .env.", spec.rtspAddress), "")
		return
	}
	rtspListener.Close()
	m.set("starting", "Menjalankan Local App di latar belakang…", spec.log)
	done, err := launch(spec)
	if err != nil {
		fail(err, spec.log)
		return
	}
	deadline := time.NewTimer(25 * time.Second)
	defer deadline.Stop()
	for {
		if localAppResponds(ctx, cfg.LocalURL) {
			return
		}
		select {
		case <-ctx.Done():
			return
		case err := <-done:
			if err == nil {
				err = errors.New("proses berhenti")
			}
			fail(fmt.Errorf("Local App berhenti saat startup (%v). Periksa log startup.", err), spec.log)
			return
		case <-deadline.C:
			fail(errors.New("Local App belum merespons. Periksa port API, konfigurasi, dan log startup."), spec.log)
			return
		case <-time.After(400 * time.Millisecond):
		}
	}
}

type localAppStatus struct {
	Success bool
	Data    struct {
		Configured *bool
		APIURLs    []string `json:"api_urls"`
	}
}

func localAppResponds(ctx context.Context, base string) bool {
	_, ok := probeLocalApp(ctx, base)
	return ok
}

func probeLocalApp(ctx context.Context, base string) (localAppStatus, bool) {
	var response localAppStatus
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, base+"/api/v1/local/status", nil)
	if err != nil {
		return response, false
	}
	client := http.Client{Timeout: 1200 * time.Millisecond, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		return response, false
	}
	defer res.Body.Close()
	ok := res.StatusCode == http.StatusOK && json.NewDecoder(io.LimitReader(res.Body, 128<<10)).Decode(&response) == nil && response.Success && response.Data.Configured != nil
	return response, ok
}
