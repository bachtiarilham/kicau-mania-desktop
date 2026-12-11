package vlc

import (
	"context"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	"kicau.desktop/cctv/internal/player/model"
)

func TestPortraitRenderPixels(t *testing.T) {
	dir, vlc := os.Getenv("KICAU_TEST_MEDIA_BIN"), os.Getenv("KICAU_TEST_VLC")
	if dir == "" || vlc == "" {
		t.Skip("requires VLC, FFmpeg and an interactive Windows desktop")
	}
	file := filepath.Join(t.TempDir(), "bars.mp4")
	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, filepath.Join(dir, "ffmpeg.exe"), "-loglevel", "error", "-f", "lavfi", "-i", "color=c=red:s=2304x1296:r=20,drawbox=x=768:y=0:w=768:h=1296:color=lime:t=fill,drawbox=x=1536:y=0:w=768:h=1296:color=blue:t=fill", "-t", "14", "-c:v", "libx265", "-preset", "ultrafast", "-x265-params", "pools=3:frame-threads=2:log-level=error:keyint=20", file)
	if data, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v: %s", err, data)
	}
	source := (&url.URL{Scheme: "file", Path: "/" + strings.TrimPrefix(filepath.ToSlash(file), "/")}).String()
	testPanelPlayback(t, vlc, source, time.Second, false, func(w *Worker, panel uintptr) {
		user := windows.NewLazySystemDLL("user32.dll")
		pixel := windows.NewLazySystemDLL("gdi32.dll").NewProc("GetPixel")
		point := [2]int32{120, 150}
		user.NewProc("ClientToScreen").Call(panel, uintptr(unsafe.Pointer(&point)))
		dc, _, _ := user.NewProc("GetDC").Call(0)
		defer user.NewProc("ReleaseDC").Call(0, dc)
		for _, size := range []float64{1, 0.5} {
			for _, pan := range []int{-1, 0, 1, -1} {
				w.SetCrop(model.Crop{Portrait: true, X: size, Y: size, PanX: float64(pan)})
				var color uintptr
				for deadline := time.Now().Add(950 * time.Millisecond); ; {
					time.Sleep(100 * time.Millisecond)
					color, _, _ = pixel.Call(dc, uintptr(point[0]), uintptr(point[1]))
					rgb := [3]byte{byte(color), byte(color >> 8), byte(color >> 16)}
					if rgb[pan+1] > 160 && rgb[(pan+2)%3] < 64 && rgb[(pan+3)%3] < 64 {
						break
					}
					if time.Now().After(deadline) {
						t.Errorf("unexpected pixel for size=%v pan=%d BGR=%06x", size, pan, color)
						break
					}
				}
				t.Logf("size=%v pan=%d BGR=%06x", size, pan, color)
			}
		}
	})
}

func TestPortraitLivePanel(t *testing.T) {
	vlc, source := os.Getenv("KICAU_TEST_VLC"), os.Getenv("KICAU_TEST_PORTRAIT_RTSP")
	if vlc == "" || source == "" {
		t.Skip("requires an illuminated RTSP scene and interactive desktop")
	}
	testPanelPlayback(t, vlc, source, time.Second, false, func(w *Worker, panel uintptr) {
		user := windows.NewLazySystemDLL("user32.dll")
		pixel := windows.NewLazySystemDLL("gdi32.dll").NewProc("GetPixel")
		point := [2]int32{}
		user.NewProc("ClientToScreen").Call(panel, uintptr(unsafe.Pointer(&point)))
		dc, _, _ := user.NewProc("GetDC").Call(0)
		defer user.NewProc("ReleaseDC").Call(0, dc)
		for _, size := range []float64{1, 0.5} {
			for _, pan := range []float64{-1, 0, 1} {
				crop := model.Crop{Portrait: true, X: size, Y: size, PanX: pan}
				w.SetCrop(crop)
				before, _ := w.Stats()
				time.Sleep(700 * time.Millisecond)
				after, ok := w.Stats()
				if !ok || after.DisplayedPictures <= before.DisplayedPictures {
					t.Errorf("frame stalled pan=%v", pan)
				}
				lit := 0
				for x := 20; x < 240; x += 40 {
					for y := 25; y < 300; y += 50 {
						rgb, _, _ := pixel.Call(dc, uintptr(point[0])+uintptr(x), uintptr(point[1])+uintptr(y))
						if rgb != 0xffffffff && max(byte(rgb), byte(rgb>>8), byte(rgb>>16)) > 12 {
							lit++
						}
					}
				}
				t.Logf("size=%v pan=%v nonblack=%d/36", size, pan, lit)
				if lit == 0 {
					t.Errorf("black panel pan=%v", pan)
				}
			}
		}
	})
}
