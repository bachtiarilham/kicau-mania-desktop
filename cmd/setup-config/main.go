package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"unsafe"

	"golang.org/x/sys/windows"
	"kicau.desktop/cctv/internal/config/repository"
	"kicau.desktop/cctv/internal/engine/startup"
)

func main() {
	if len(os.Args) < 2 {
		os.Exit(20)
	}
	if os.Args[1] == "busy" && len(os.Args) == 3 {
		busy, err := processUnder(os.Args[2])
		if err != nil {
			os.Exit(20)
		}
		if busy {
			os.Exit(10)
		}
		return
	}
	dir := filepath.Join(os.Getenv("LOCALAPPDATA"), "KicauManiaCCTV")
	store := &repository.Store{Dir: dir}
	switch os.Args[1] {
	case "inspect":
		role, err := store.InstalledRole()
		if err != nil {
			os.Exit(20)
		}
		os.Exit(map[string]int{"new": 0, "local": 10, "connect": 11, "legacy": 12}[role])
	case "check", "apply":
		if len(os.Args) != 8 {
			os.Exit(20)
		}
		mode, host, api, rtsp, folder := os.Args[3], os.Args[4], os.Args[5], os.Args[6], os.Args[7]
		input := repository.InstallSettings{Mode: mode, Host: host, APIPort: api, RTSPPort: rtsp, Directory: folder}
		if err := store.InstallConfig(input, false); err != nil {
			fail(os.Args[2], err)
		}
		if mode == "local" && folder != "" {
			if err := startup.CheckExisting(folder, "http://127.0.0.1:"+api, "rtsp://127.0.0.1:"+rtsp); err != nil {
				fail(os.Args[2], err)
			}
		}
		apply := os.Args[1] == "apply"
		if apply {
			if err := os.MkdirAll(dir, 0700); err != nil {
				fail(os.Args[2], err)
			}
		}
		if err := store.InstallConfig(input, apply); err != nil {
			fail(os.Args[2], err)
		}
	default:
		os.Exit(20)
	}
}

func fail(path string, err error) {
	_ = os.WriteFile(path, []byte(fmt.Sprint(err)), 0600)
	os.Exit(20)
}

func processUnder(root string) (bool, error) {
	prefix := strings.ToLower(filepath.Clean(root)) + string(os.PathSeparator)
	snapshot, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return false, err
	}
	defer windows.CloseHandle(snapshot)
	entry := windows.ProcessEntry32{Size: uint32(unsafe.Sizeof(windows.ProcessEntry32{}))}
	for err = windows.Process32First(snapshot, &entry); err == nil; err = windows.Process32Next(snapshot, &entry) {
		name := strings.ToLower(windows.UTF16ToString(entry.ExeFile[:]))
		if name != "kicau-mania-desktop.exe" && name != "local-server.exe" && name != "mediamtx.exe" && name != "ffmpeg.exe" && name != "ffprobe.exe" {
			continue
		}
		handle, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, entry.ProcessID)
		if err != nil {
			continue
		}
		path := make([]uint16, 32768)
		length := uint32(len(path))
		err = windows.QueryFullProcessImageName(handle, 0, &path[0], &length)
		windows.CloseHandle(handle)
		if err == nil && strings.HasPrefix(strings.ToLower(windows.UTF16ToString(path[:length])), prefix) {
			return true, nil
		}
	}
	if err != nil && !errors.Is(err, windows.ERROR_NO_MORE_FILES) {
		return false, err
	}
	return false, nil
}
