package startup

import (
	"context"

	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"kicau.desktop/cctv/internal/config/model"
)

func TestDedicatedLocalAppSurvivesDesktop(t *testing.T) {
	folder := os.Getenv("KICAU_TEST_DEDICATED_ENGINE")
	if folder == "" {
		t.Skip("requires a disposable Local App folder and a spare port")
	}
	port := os.Getenv("KICAU_TEST_DEDICATED_PORT")
	if port == "" {
		t.Fatal("configure an explicit test port")
	}
	cfg := fixtureConfig()
	cfg.LocalURL = "http://127.0.0.1:" + port
	cfg.RTSPBase = "rtsp://127.0.0.1:" + os.Getenv("KICAU_TEST_DEDICATED_RTSP_PORT")
	bundle := ""
	logRoot := folder
	cfg.EngineDirectory = folder
	if os.Getenv("KICAU_TEST_BUNDLED_ENGINE") == "1" {
		cfg.EngineDirectory = ""
		bundle = folder
		logRoot = filepath.Join(folder, "LocalApp")
	}
	if localAppResponds(t.Context(), cfg.LocalURL) {
		t.Fatal("test port already hosts a Local App")
	}
	var first, second Manager
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	for _, manager := range []*Manager{&first, &second} {
		go manager.Run(ctx, cfg, folder, bundle)
	}
	for _, manager := range []*Manager{&first, &second} {
		for deadline := time.Now().Add(28 * time.Second); ; {
			if status := manager.Status(); status.State == "connected" {
				break
			} else if status.State == "failed" || time.Now().After(deadline) {
				t.Fatalf("startup %+v", status)
			}
			time.Sleep(100 * time.Millisecond)
		}
	}
	cancel()
	reopened := Manager{}
	cfg.EngineDirectory = filepath.Join(folder, "absent")
	reopened.start(t.Context(), cfg, folder, "")
	if reopened.Status().State == "failed" || !localAppResponds(t.Context(), cfg.LocalURL) {
		t.Fatal("engine did not survive desktop closure")
	}
	log, err := os.ReadFile(filepath.Join(logRoot, "logs", "desktop-startup.log"))
	if err != nil || strings.Count(string(log), "Bootstrapping local-app") != 1 {
		t.Fatalf("expected one startup from two desktop managers: %v", err)
	}
	judge := Manager{}
	cfg.EngineMode = model.ConnectToEngine
	judgeCtx, stop := context.WithCancel(t.Context())
	defer stop()
	go judge.Run(judgeCtx, cfg, folder, "")
	for deadline := time.Now().Add(3 * time.Second); ; {
		if judge.Status().State == "connected" {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("judge connect failed")
		}
		time.Sleep(50 * time.Millisecond)
	}
}
