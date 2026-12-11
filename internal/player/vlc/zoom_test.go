package vlc

import (
	"fmt"
	"math"
	"testing"

	"kicau.desktop/cctv/internal/player/model"
)

func TestCropGeometry(t *testing.T) {
	for _, tc := range []struct {
		name         string
		video        videoTrack
		crop         model.Crop
		wantGeometry string
		wantOverride float64
	}{
		{"portrait center", videoTrack{width: 2304, height: 1296}, model.Crop{X: 1, Y: 1, Portrait: true}, "636+2+636+4", 0},
		{"portrait right at 1x", videoTrack{width: 2304, height: 1296}, model.Crop{X: 1, Y: 1, Portrait: true, PanX: 1}, "1272+2+0+4", 0},
		{"portrait left at 1x", videoTrack{width: 2304, height: 1296}, model.Crop{X: 1, Y: 1, Portrait: true, PanX: -1}, "0+2+1272+4", 0},
		{"portrait bottom right", videoTrack{width: 2304, height: 1296}, model.Crop{X: 0.5, Y: 0.5, Portrait: true, PanX: 1, PanY: 1}, "1792+656+0+0", 0},
		{"portrait edge", videoTrack{width: 2304, height: 1296}, model.Crop{X: 0.5, Y: 0.5, PanX: 1, PanY: -1, Portrait: true}, "1792+0+0+656", 0},
		{"uniform", videoTrack{width: 1920, height: 1080}, model.CropFromZoom(150), "1280x720+320+180", 0},
		{"independent", videoTrack{width: 1920, height: 1080}, model.Crop{X: 0.5, Y: 0.75}, "960x810+480+135", 8.0 / 3},
		{"restore Y", videoTrack{width: 640, height: 360}, model.Crop{X: 0.5, Y: 1}, "320x360+160+0", 32.0 / 9},
		{"odd frame", videoTrack{width: 641, height: 361}, model.CropFromZoom(200), "320x180+160+90", (641.0 / 361) * (641.0 / 361) / (320.0 / 180)},
		{"non-square pixels", videoTrack{width: 720, height: 480, sarNum: 8, sarDen: 9}, model.Crop{X: 0.5, Y: 1}, "360x480+180+0", 8.0 / 3},
		{"rotated", videoTrack{width: 1920, height: 1080, orientation: 5}, model.Crop{X: 0.5, Y: 1}, "1920x540+0+270", 8.0 / 9},
	} {
		t.Run(tc.name, func(t *testing.T) {
			geometry, aspect := cropGeometry(tc.video, tc.crop)
			if geometry != tc.wantGeometry {
				t.Errorf("crop = %q, want %q", geometry, tc.wantGeometry)
			}
			if tc.wantOverride == 0 {
				if aspect != "" {
					t.Errorf("unexpected aspect override %q", aspect)
				}
				return
			}
			var numerator, denominator int
			_, err := fmt.Sscanf(aspect, "%d:%d", &numerator, &denominator)
			if err != nil || denominator == 0 || math.Abs(float64(numerator)/float64(denominator)-tc.wantOverride) > 0.001 {
				t.Errorf("aspect override = %q, want ratio %f", aspect, tc.wantOverride)
			}
		})
	}
}
