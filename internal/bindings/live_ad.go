package bindings

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
)

func (d *Desktop) UploadLiveAd() (any, error) {
	dlg := d.app.Dialog.OpenFile().
		CanChooseDirectories(false).
		CanChooseFiles(true).
		AddFilter("Video MP4", "*.mp4").
		SetTitle("Pilih video iklan").
		AttachToWindow(d.window)
	path, err := dlg.PromptForSingleSelection()
	if err != nil || path == "" {
		return nil, err
	}
	if !strings.EqualFold(filepath.Ext(path), ".mp4") {
		return nil, errors.New("Pilih file MP4")
	}
	file, err := os.Open(path)
	if err != nil {
		return nil, errors.New("File iklan tidak dapat dibuka")
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() <= 0 || info.Size() > 128<<20 {
		return nil, errors.New("Ukuran video iklan harus antara 1 byte dan 128 MiB")
	}
	return d.container.Engine.UploadLiveAd(d.ctx, info.Name(), file, info.Size(), func(percent int) {
		d.app.Event.Emit("livestream:upload", percent)
	})
}
