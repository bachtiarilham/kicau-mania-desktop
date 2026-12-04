package gateway

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"time"
)

func (c *Client) UploadLiveAd(ctx context.Context, name string, file io.Reader, size int64, progress func(int)) (any, error) {
	ctx, cancel := context.WithTimeout(ctx, 4*time.Minute+10*time.Second)
	defer cancel()
	r := &uploadReader{Reader: file, size: size, progress: progress, lastPercent: -1}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.Base+"/api/v1/desktop/livestream/ads/upload?"+url.Values{"name": {name}}.Encode(), r)
	if err != nil {
		return nil, err
	}
	req.ContentLength = size
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Content-Type", "video/mp4")
	req.Header.Set("X-Local-Control", c.Nonce())
	client := *c.http
	client.Timeout = 0
	resp, err := client.Do(req)
	if err != nil {
		return nil, errors.New("Unggahan iklan ke Local App gagal")
	}
	defer resp.Body.Close()
	var playlist any
	err = decodeResponse(resp, &playlist)
	return playlist, err
}

type uploadReader struct {
	io.Reader
	size, read  int64
	lastPercent int
	progress    func(int)
}

func (r *uploadReader) Read(p []byte) (int, error) {
	n, err := r.Reader.Read(p)
	r.read += int64(n)
	percent := int(r.read * 100 / r.size)
	if percent != r.lastPercent {
		r.lastPercent = percent
		r.progress(percent)
	}
	return n, err
}
