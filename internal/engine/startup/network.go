package startup

import (
	"context"
	"net"
	"net/url"
	"time"
)

func checkArenaNetwork(ctx context.Context, rtsp string, origins []string) string {
	addresses, err := net.InterfaceAddrs()
	if err != nil {
		return "Alamat jaringan Server Arena belum dapat diperiksa."
	}
	for _, origin := range origins {
		u, err := url.Parse(origin)
		if err != nil || u.Hostname() == "" || u.Port() == "" {
			continue
		}
		ip := net.ParseIP(u.Hostname())
		if ip == nil || ip.To4() == nil || !ip.IsPrivate() {
			continue
		}
		assigned := false
		for _, address := range addresses {
			if subnet, ok := address.(*net.IPNet); ok && subnet.IP.Equal(ip) {
				assigned = true
				break
			}
		}
		if !assigned {
			continue
		}
		media, err := url.Parse(rtsp)
		if err != nil {
			break
		}
		if !tcpOpen(ctx, u.Host) || !tcpOpen(ctx, net.JoinHostPort(ip.String(), media.Port())) {
			return "Server Arena " + ip.String() + ": port API atau RTSP belum terbuka pada alamat jaringan. Periksa Pengaturan Arena dan minta IT cabang memeriksa firewall jika PC juri gagal tersambung."
		}
		return "Server Arena " + ip.String() + ": port API dan RTSP merespons pada alamat jaringan. Jika PC juri gagal tersambung, minta IT cabang memeriksa firewall."
	}
	return "Akses PC juri belum terverifikasi. Pilih IP server dan daftarkan IP juri di Pengaturan Arena."
}

func tcpOpen(ctx context.Context, address string) bool {
	conn, err := (&net.Dialer{Timeout: 350 * time.Millisecond}).DialContext(ctx, "tcp", address)
	if err != nil {
		return false
	}
	conn.Close()
	return true
}
