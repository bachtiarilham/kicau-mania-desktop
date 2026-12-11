package vlc

import (
	"fmt"
	"math"
	"unsafe"

	"kicau.desktop/cctv/internal/player/model"
)

func (w *Worker) SetCrop(crop model.Crop) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.crop = crop
	w.applyCrop()
}

func (w *Worker) applyCrop() {
	if w.player == 0 || !w.crop.Valid() {
		return
	}
	if w.lib.call("libvlc_media_player_has_vout", w.player) == 0 {
		w.appliedCrop = model.Crop{}
		return
	}
	if w.appliedCrop == w.crop {
		return
	}
	if !w.crop.Portrait && w.crop.X == 1 && w.crop.Y == 1 {
		w.lib.call("libvlc_video_set_crop_geometry", w.player, 0)
		w.lib.call("libvlc_video_set_aspect_ratio", w.player, 0)
		w.appliedCrop = w.crop
		return
	}
	video, ok := w.videoTrack()
	if !ok {
		return
	}
	geometry, aspect := cropGeometry(video, w.crop)
	if aspect != "" {
		w.lib.text("libvlc_video_set_aspect_ratio", w.player, aspect)
	} else {
		w.lib.call("libvlc_video_set_aspect_ratio", w.player, 0)
	}
	w.lib.text("libvlc_video_set_crop_geometry", w.player, geometry)
	w.appliedCrop = w.crop
}

type mediaTrack struct {
	codec, originalCodec uint32
	id, kind             int32
	profile, level       int32
	video                *videoTrack
}

type videoTrack struct {
	height, width       uint32
	sarNum, sarDen      uint32
	frameRate, frameDen uint32
	orientation         uint32
}

func (w *Worker) videoTrack() (videoTrack, bool) {
	var tracks **mediaTrack
	count := w.lib.call("libvlc_media_tracks_get", w.media, uintptr(unsafe.Pointer(&tracks)))
	if tracks == nil || count == 0 {
		return videoTrack{}, false
	}
	defer w.lib.call("libvlc_media_tracks_release", uintptr(unsafe.Pointer(tracks)), count)
	active := int32(w.lib.call("libvlc_video_get_track", w.player))
	for _, track := range unsafe.Slice(tracks, int(count)) {
		if track.kind == 1 && (active < 0 || track.id == active) && track.video != nil &&
			track.video.width >= 2 && track.video.height >= 2 {
			return *track.video, true
		}
	}
	return videoTrack{}, false
}

func cropGeometry(video videoTrack, crop model.Crop) (geometry, aspect string) {
	if crop.Portrait {
		width, height := int(video.width), int(video.height)
		units := max(1, int(math.Floor(math.Min(float64(width)*crop.X/8, float64(height)*crop.Y/10)+1e-8)))
		cw, ch := 8*units, 10*units
		left := 2 * int(float64(width-cw)*(1+crop.PanX)/4)
		top := 2 * int(float64(height-ch)*(1+crop.PanY)/4)
		return fmt.Sprintf("%d+%d+%d+%d", left, top, width-cw-left, height-ch-top), ""
	}
	if video.orientation >= 4 {
		crop.X, crop.Y = crop.Y, crop.X
	}
	width, height := int(video.width), int(video.height)
	cropWidth, cropHeight := cropDimension(width, crop.X), cropDimension(height, crop.Y)
	geometry = fmt.Sprintf("%dx%d+%d+%d", cropWidth, cropHeight, (width-cropWidth)/2, (height-cropHeight)/2)
	if width*cropHeight == height*cropWidth {
		return geometry, ""
	}

	sar := 1.0
	if video.sarNum != 0 && video.sarDen != 0 {
		sar = float64(video.sarNum) / float64(video.sarDen)
	}
	// VLC derives pixel aspect from uncropped dimensions, then applies the crop.
	rawAspect := float64(width) / float64(height)
	override := rawAspect * sar * (rawAspect / (float64(cropWidth) / float64(cropHeight)))
	denominator := int(math.Max(1, 65535/math.Max(1, override)))
	numerator := max(1, int(math.Round(override*float64(denominator))))
	return geometry, fmt.Sprintf("%d:%d", numerator, denominator)
}

func cropDimension(pixels int, ratio float64) int {
	if ratio == 1 {
		return pixels
	}
	return max(2, int(float64(pixels)*ratio/2)*2)
}
