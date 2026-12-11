# Kicau Mania Desktop

Aplikasi desktop Windows amd64 berbasis **Wails v3, Go, Svelte 5, dan Tailwind CSS**. Masuk dengan akun Cloud untuk membuka ruang kerja sesuai role.

| Role | Halaman |
| --- | --- |
| **Superadmin** | Live Streaming 24 Gantangan, Rekaman & Arsip (lokal dan Cloud), Pengaturan Arena, serta Pengaturan desktop. |
| **Operator** | Checklist & Kontrol Ronde, Live Streaming 24 Gantangan, serta Rekaman & Arsip untuk rekaman lokal. |
| **Juri** | Monitor penilaian 3×2 dengan penugasan zona dan timer ronde dari Local App. |

Akun yang hanya memiliki role Admin Cloud tetap dipakai untuk panel web. Desktop menerima Superadmin, Operator, dan Juri.

---

## 1. Arsitektur Sistem

```text
NVR HEVC/H.265 ── RTSP/TCP ── local-app / MediaMTX (Port 8554) ── RTSP/TCP ── desktop / libVLC
                                      │
                                      ├── Recording MKV (Stream Copy)
                                      └── Upload Multipart S3 ke Cloud
Desktop (Wails v3) ── Go Client ── HTTP/WS Local-App (8090) + HTTPS Cloud-App (8080)
```

- **Video H.265/HEVC**: Video dan audio sumber diteruskan tanpa encode ulang (*stream copy*).
- **Dekoder Native Win32 + LibVLC**: Live video dirender langsung ke child HWND native Windows melalui LibVLC C-binding (Direct3D9/DXVA2 hardware decoding), tanpa overhead WebRTC browser.
- **Isolasi Proses**: MediaMTX, FFmpeg, dan engine recording dimiliki oleh `local-app`. Menutup aplikasi desktop tidak mematikan recording atau background upload engine.

---

## 2. Struktur Kode Modular (Clean Architecture)

Mengikuti panduan utama [GEMINI.md](GEMINI.md), repositori ini menggunakan pola **Vertical Slice (Domain-First Modular Monolith)**:

```text
internal/
├── auth/                         # Domain Autentikasi Cloud
│   ├── contract.go               # Interface AuthUsecase, CloudGateway
│   ├── gateway/                  # Client HTTP ke Cloud App
│   └── usecase/                  # Logika login, token, & validasi hak akses
├── config/                       # Domain Pengaturan Desktop
│   ├── contract.go               # Interface ConfigUsecase, ConfigStore
│   ├── model/                    # Struct Config
│   ├── repository/               # Penyimpanan terenkripsi Windows DPAPI & JSON
│   └── usecase/                  # Preferensi & direktori rekaman
├── engine/                       # Domain Edge / Local-App
│   ├── contract.go               # Interface EngineUsecase, LocalEngineGateway
│   ├── gateway/                  # Client HTTP & WebSocket ke Local-App
│   └── usecase/                  # Logika pairing, session state, & metrics
├── player/                       # Domain Video & Dekoder Native
│   ├── contract.go               # Interface PlayerUsecase, PlayerDriver
│   ├── model/                    # Rect, PlayerStatus
│   ├── driver/                   # Windows HWND LibVLC manager (windows/, vlc/)
│   └── usecase/                  # Geometry player, zoom, & playback
├── recording/                    # Domain Rekaman & Ekspor
│   ├── contract.go               # Interface RecordingUsecase
│   └── usecase/                  # Ekspor video dan auto-save sesi rekaman
├── bindings/                     # Wails v3 RPC Facade (delegasi modular per domain)
├── container/                    # Dependency Injection Container
└── app/                          # Entrypoint & Wails Lifecycle

frontend/src/
├── App.svelte                    # Navigasi sesuai role
└── lib/
    ├── domains/                  # auth, cameras, engine, operator, recordings, rounds, sessions
    ├── components/               # Komponen UI bersama
    └── shared/                   # Adapter Wails RPC dan utilitas bersama
```

---

## 3. Prasyarat & Lingkungan

| Komponen | Versi / Kebutuhan |
| :--- | :--- |
| **OS** | Windows 10/11 amd64 (menggunakan Win32 HWND dan Windows DPAPI) |
| **Go** | 1.26+ |
| **Node.js** | 24 |
| **Package Manager** | `pnpm` |
| **WebView** | Microsoft Edge WebView2 Runtime |
| **VLC Runtime** | libVLC 3.0.24 amd64 (diunduh via script `scripts/fetch-deps.ps1`) |
| **Local-App** | Local Edge Media Engine berjalan pada port `8090` |

---

## 4. Alur Menjalankan Aplikasi

### A. Setup Pertama
Jalankan PowerShell dari root folder `kicau-mania-desktop`:
```powershell
# 1. Unduh dependency Go dan install dependency frontend
go mod download
pnpm --dir frontend install --frozen-lockfile

# 2. Unduh runtime LibVLC yang terverifikasi SHA-256
.\scripts\fetch-deps.ps1

# 3. Build pertama kali
.\scripts\build.ps1
```

### B. Menjalankan dalam Mode Development
```powershell
go run github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0 dev -config config.yml -port 9245
```

---

## 5. Pemeriksaan & Pengujian Otomatis

Verifikasi sistem dapat dijalankan melalui CLI orchestrator atau perintah standar:

```powershell
# Menggunakan agent-ctl dari repo backend (Direkomendasikan)
..\..\go\kicau-mania\bin\agent-ctl.exe verify desktop --no-smoke

# Pengujian manual Go dan Svelte
go test ./...
cd frontend
pnpm check
pnpm test
```

---

## 6. Rujukan Peta Fitur (Feature Maps)

Lihat [arsitektur](docs/architecture.md), [kontrak media Cloud](docs/cloud-media-contract.md), [catatan verifikasi](docs/acceptance.md), dan [peta fitur](feature-map/README.md).

- **`01-auth-and-session.md`**: Autentikasi multi-peran dan pairing sesi arena.
- **`02-operator-console.md`**: Tampilan 24 gantangan, filter zona, dan sorotan kamera.
- **`03-juri-hud.md`**: Layar juri kuadran 3x2 dan HUD rotasi shift.
- **`04-recordings-and-whatsapp.md`**: Manajemen arsip video dan sharing WhatsApp.
- **`05-desktop-settings.md`**: Preferensi penyimpanan lokal dan integrasi local-app.

## Pemasangan di PC cabang

Jalankan KicauMania-Setup versi Windows x64 dan pilih peran PC. Installer membuat shortcut Kicau Mania di Start Menu untuk akun Windows yang menjalankannya.

- **Server Arena** memasang Desktop dan Local App. Untuk konfigurasi baru, biarkan folder Local App lama kosong. Untuk arena lama, pilih folder dengan file .env dan local-server.exe, yang juga bisa berada di subfolder bin. Desktop memakai kamera, pairing, serta rekaman di folder itu.
- **PC Juri** memasang Desktop. Masukkan IP Server Arena. Port bawaan API 8090 dan RTSP 8554 bisa diubah pada pengaturan lanjutan.

Pada Server Arena, gunakan Pengaturan Arena untuk memilih IP server dan mendaftarkan IP juri. Status koneksi dan pemeriksaan port jaringan tersedia pada layar masuk. Local App tetap berjalan setelah desktop ditutup. Jika koneksi dari PC juri gagal meskipun alamatnya benar, minta IT cabang memeriksa akses firewall.

Jalankan Setup versi baru untuk upgrade. Setup mempertahankan mode dan konfigurasi yang tersimpan. Proses Local App yang sedang berjalan dapat digunakan sampai startup berikutnya. Uninstall mempertahankan folder data dan rekaman.

### Build installer terbaru

Perbarui source Desktop dan Local App di masing-masing repo, lalu jalankan ini dari repo Desktop dengan nomor versi baru.

    pwsh -File scripts/build-release.ps1 -Version 0.1.2

Skrip membangun ulang Desktop dan Local App dari source yang sedang ada di workspace. Hasilnya satu Setup.exe Windows x64 dan checksum SHA-256 di bin/installers. Versi yang sudah ada ditolak supaya installer lama tidak tertimpa.

Saat build pertama di PC baru, sertakan folder paket portable Local App yang berisi FFmpeg, FFprobe, MediaMTX, dan lisensi media. Paket itu dipakai sebagai sumber dependensi. Executable Local App tetap dibangun ulang. Jika ISCC.exe belum terdeteksi, sertakan lokasi compiler.

    pwsh -File scripts/build-release.ps1 -Version 0.1.2 -MediaPackage C:/build/local-app-portable -InnoCompiler "C:/Program Files (x86)/Inno Setup 6/ISCC.exe"

Jika source Local App berada di lokasi lain, tambahkan -LocalAppRoot C:/path/ke/local-app. Lokasi yang berhasil dipakai disimpan secara lokal di bin/installer-build.local.json.

Untuk provisioning senyap, gunakan /ROLE=server atau /ROLE=judge pada instalasi pertama. Mode juri memerlukan /SERVERIP=192.168.1.10. Opsi /APIPORT, /RTSPPORT, dan /ENGINEFOLDER tersedia untuk konfigurasi khusus.
