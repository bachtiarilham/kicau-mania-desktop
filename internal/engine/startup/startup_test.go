package startup

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"kicau.desktop/cctv/internal/config/model"
)

func fixtureConfig() model.Config {
	return model.Config{EngineMode: model.StartLocalEngine, LocalURL: "http://127.0.0.1:8090", RTSPBase: "rtsp://127.0.0.1:8554"}
}

func TestPrepareReusesExistingFolder(t *testing.T) {
	folder := t.TempDir()
	if err := os.Mkdir(filepath.Join(folder, "bin"), 0700); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"local-server", "ffmpeg", "ffprobe", "mediamtx"} {
		writeFixture(t, filepath.Join(folder, "bin", name+".exe"), "fixture")
	}
	original := "ENGINE_ACCESS_MODE=lan\nHTTP_ADDR=0.0.0.0:8090\nDATA_DIR=./existing\nCHANNELS_JSON=[]\n"
	writeFixture(t, filepath.Join(folder, ".env"), original)
	cfg := fixtureConfig()
	cfg.EngineDirectory = folder
	spec, err := prepare(cfg, t.TempDir(), t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(folder, ".env"))
	if err != nil || string(data) != original || spec.dir != folder || spec.binary != filepath.Join(folder, "bin", "local-server.exe") {
		t.Fatal("existing installation was modified or not selected")
	}
	cfg.LocalURL = "http://127.0.0.1:8091"
	if _, err = prepare(cfg, t.TempDir(), t.TempDir()); err == nil || !strings.Contains(err.Error(), "HTTP_ADDR") {
		t.Fatalf("unexpected port result %v", err)
	}
}

func TestPrepareMissingDependency(t *testing.T) {
	folder := t.TempDir()
	writeFixture(t, filepath.Join(folder, "local-server.exe"), "fixture")
	writeFixture(t, filepath.Join(folder, ".env"), "ENGINE_ACCESS_MODE=lan\nFFMPEG_BIN=./missing/ffmpeg.exe\n")
	cfg := fixtureConfig()
	cfg.EngineDirectory = folder
	if _, err := prepare(cfg, t.TempDir(), t.TempDir()); err == nil || !strings.Contains(err.Error(), "FFMPEG_BIN") {
		t.Fatalf("expected missing FFmpeg error, got %v", err)
	}
}

func TestStartIdentifiesOccupiedPortAndExistingEngine(t *testing.T) {
	for _, engine := range []bool{false, true} {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if engine && r.URL.Path == "/api/v1/local/status" {
				w.Write([]byte(`{"success":true,"data":{"configured":false}}`))
				return
			}
			w.Write([]byte(`{"success":true,"data":{"status":"UP"}}`))
		}))
		defer server.Close()
		cfg := fixtureConfig()
		cfg.LocalURL = server.URL
		m := Manager{}
		m.start(t.Context(), cfg, t.TempDir(), t.TempDir())
		got := m.Status()
		if engine && got.State == "failed" || !engine && (got.State != "failed" || !strings.Contains(got.Message, "sedang dipakai")) {
			t.Fatalf("engine=%v status=%+v", engine, got)
		}
	}
}

func TestConnectModeNeverStartsEvenForLegacyLoopback(t *testing.T) {
	l, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := l.Addr().String()
	l.Close()
	for _, legacy := range []string{`{}`, `{"engine_mode":"connect"}`} {
		cfg := fixtureConfig()
		cfg.EngineMode = ""
		if err := json.Unmarshal([]byte(legacy), &cfg); err != nil {
			t.Fatal(err)
		}
		cfg.LocalURL = "http://" + addr
		stateDir := t.TempDir()
		ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
		m := Manager{}
		m.Run(ctx, cfg, stateDir, t.TempDir())
		cancel()
		if got := m.Status(); got.State != "offline" || !strings.Contains(got.Message, cfg.LocalURL) {
			t.Fatalf("unexpected status %+v", got)
		}
		if _, err := os.Stat(filepath.Join(stateDir, "LocalApp")); !os.IsNotExist(err) {
			t.Fatal("connect mode wrote a Local App setup")
		}
	}
}

func writeFixture(t *testing.T, path, data string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(data), 0600); err != nil {
		t.Fatal(err)
	}
}
