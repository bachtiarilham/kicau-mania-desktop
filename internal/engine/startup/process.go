package startup

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"

	"github.com/joho/godotenv"
	"golang.org/x/sys/windows"

	"kicau.desktop/cctv/internal/config/model"
)

type launchSpec struct {
	binary, dir, log string
	rtspAddress      string
	env              []string
}

func CheckExisting(directory, localURL, rtspBase string) error {
	if !filepath.IsAbs(directory) {
		return errors.New("Pilih folder Local App yang sudah ada.")
	}
	_, err := prepare(model.Config{EngineDirectory: directory, LocalURL: localURL, RTSPBase: rtspBase}, "", "")
	return err
}

func prepare(cfg model.Config, appData, bundle string) (launchSpec, error) {
	spec := launchSpec{dir: cfg.EngineDirectory, env: os.Environ()}
	if spec.dir == "" {
		spec.dir = filepath.Join(appData, "LocalApp")
		spec.binary = filepath.Join(bundle, "local-server.exe")
	} else {
		for _, dir := range []string{spec.dir, filepath.Join(spec.dir, "bin")} {
			binary := filepath.Join(dir, "local-server.exe")
			if isFile(binary) {
				spec.binary = binary
				break
			}
		}
	}
	if !isFile(spec.binary) {
		return spec, errors.New("local-server.exe tidak ditemukan. Gunakan paket gabungan atau pilih folder Local App lama.")
	}
	configPath := filepath.Join(spec.dir, ".env")
	if cfg.EngineDirectory == "" && !isFile(configPath) {
		api, _ := url.Parse(cfg.LocalURL)
		rtsp, _ := url.Parse(cfg.RTSPBase)
		apiPort, rtspPort := api.Port(), rtsp.Port()
		if apiPort == "" {
			apiPort = "80"
		}
		if rtspPort == "" {
			rtspPort = "554"
		}
		if err := os.MkdirAll(spec.dir, 0700); err != nil {
			return spec, err
		}
		file, err := os.OpenFile(configPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			return spec, err
		}
		_, err = fmt.Fprintf(file, "ENGINE_ACCESS_MODE=lan\nHTTP_ADDR=127.0.0.1:%s\nRTSP_ADDR=127.0.0.1:%s\nRTSP_BASE_URL=%s\nDATA_DIR=./data\nRUNTIME_DIR=./runtime\nCHANNELS_JSON=[]\n", apiPort, rtspPort, cfg.RTSPBase)
		closeErr := file.Close()
		if err != nil {
			return spec, err
		}
		if closeErr != nil {
			return spec, closeErr
		}
	}
	values, err := godotenv.Read(configPath)
	if err != nil {
		return spec, errors.New("File .env Local App tidak dapat dibaca. Periksa folder yang dipilih.")
	}
	valueOf := func(key string) string {
		if value, ok := os.LookupEnv(key); ok {
			return value
		}
		return values[key]
	}
	if valueOf("ENGINE_ACCESS_MODE") != "lan" {
		return spec, errors.New("Konfigurasi Local App harus memakai ENGINE_ACCESS_MODE=lan.")
	}
	api, _ := url.Parse(cfg.LocalURL)
	configuredAddress := valueOf("HTTP_ADDR")
	if configuredAddress == "" {
		configuredAddress = "127.0.0.1:8090"
	}
	_, configuredPort, err := net.SplitHostPort(configuredAddress)
	requestedPort := api.Port()
	if requestedPort == "" {
		requestedPort = "80"
	}
	if err != nil || configuredPort != requestedPort {
		return spec, errors.New("Port API arena berbeda dengan HTTP_ADDR di .env Local App.")
	}
	spec.rtspAddress = valueOf("RTSP_ADDR")
	if spec.rtspAddress == "" {
		spec.rtspAddress = "127.0.0.1:8554"
	}
	_, rtspPort, err := net.SplitHostPort(spec.rtspAddress)
	rtspURL, _ := url.Parse(cfg.RTSPBase)
	requestedRTSP := rtspURL.Port()
	if requestedRTSP == "" {
		requestedRTSP = "554"
	}
	if err != nil || rtspPort != requestedRTSP {
		return spec, errors.New("Port RTSP MediaMTX berbeda dengan RTSP_ADDR di .env Local App.")
	}
	for _, dep := range []struct{ key, name string }{{"FFMPEG_BIN", "ffmpeg"}, {"FFPROBE_BIN", "ffprobe"}, {"MEDIAMTX_BIN", "mediamtx"}} {
		value := os.Getenv(dep.key)
		if value == "" {
			value = values[dep.key]
		}
		if value != "" {
			if _, ok := resolveDependency(spec.dir, value); !ok {
				return spec, fmt.Errorf("Dependensi %s pada %s tidak ditemukan.", dep.name, dep.key)
			}
			continue
		}
		for _, candidate := range []string{filepath.Join("bin", dep.name+".exe"), dep.name + ".exe"} {
			base := spec.dir
			if cfg.EngineDirectory == "" {
				base = bundle
			}
			if binary, ok := resolveDependency(base, candidate); ok {
				spec.env = append(spec.env, dep.key+"="+binary)
				value = binary
				break
			}
		}
		if value == "" {
			if _, err := exec.LookPath(dep.name); err != nil {
				return spec, fmt.Errorf("Dependensi %s tidak ditemukan. Periksa paket Local App.", dep.name)
			}
		}
	}
	spec.log = filepath.Join(spec.dir, "logs", "desktop-startup.log")
	return spec, nil
}

func resolveDependency(dir, value string) (string, bool) {
	if filepath.IsAbs(value) {
		return value, isFile(value)
	}
	if candidate := filepath.Join(dir, value); isFile(candidate) {
		return candidate, true
	}
	if strings.ContainsAny(value, "/\\") {
		path := filepath.Join(dir, value)
		return path, isFile(path)
	}
	path, err := exec.LookPath(value)
	return path, err == nil
}

func isFile(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.Mode().IsRegular()
}

func acquireStartupLock(ctx context.Context, port string) (func(), error) {
	name, err := windows.UTF16PtrFromString("Global\\KicauMania.LocalApp.Start." + port)
	if err != nil {
		return nil, err
	}
	runtime.LockOSThread()
	handle, err := windows.CreateMutex(nil, false, name)
	if err != nil && !errors.Is(err, windows.ERROR_ALREADY_EXISTS) {
		runtime.UnlockOSThread()
		return nil, err
	}
	deadline := time.Now().Add(30 * time.Second)
	for ctx.Err() == nil && time.Now().Before(deadline) {
		result, err := windows.WaitForSingleObject(handle, 200)
		if err != nil {
			break
		}
		if result == windows.WAIT_OBJECT_0 || result == windows.WAIT_ABANDONED {
			return func() { windows.ReleaseMutex(handle); windows.CloseHandle(handle); runtime.UnlockOSThread() }, nil
		}
	}
	windows.CloseHandle(handle)
	runtime.UnlockOSThread()
	return nil, errors.New("Startup Local App masih ditangani oleh desktop lain.")
}

func launch(spec launchSpec) (<-chan error, error) {
	if err := os.MkdirAll(filepath.Dir(spec.log), 0700); err != nil {
		return nil, err
	}
	log, err := os.OpenFile(spec.log, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return nil, err
	}
	defer log.Close()
	cmd := exec.Command(spec.binary, "-env", ".env")
	cmd.Dir, cmd.Env = spec.dir, spec.env
	cmd.Stdout, cmd.Stderr = log, log
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: windows.CREATE_NEW_PROCESS_GROUP | windows.DETACHED_PROCESS, HideWindow: true}
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("Local App gagal dijalankan: %w", err)
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	return done, nil
}
