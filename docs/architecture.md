# Arsitektur Kicau Mania Desktop

Dokumen ini menjelaskan arsitektur internal, aliran data, dan integrasi perangkat lunak pada aplikasi `kicau-mania-desktop`.

---

## 1. Diagram Aliran Data & Integrasi

```mermaid
flowchart TD
    subgraph Hardware["Perangkat Keras & Jaringan Lokal"]
        NVR["NVR Kamera Arena<br/>(HEVC / H.265 RTSP)"]
    end

    subgraph Edge["local-app (Edge Engine :8090)"]
        MediaMTX["MediaMTX RTSP Hub (:8554)"]
        FFmpeg["FFmpeg PCM Audio Meter"]
        RecEngine["Recording Engine (Stream Copy MKV)"]
        UploadWorker["Background Upload Worker"]
    end

    subgraph Desktop["kicau-mania-desktop (Wails v3)"]
        subgraph Frontend["Frontend (Svelte 5 Runes)"]
            OperatorUI["Operator dan Superadmin<br/>(Live Streaming 24 Gantangan)"]
            JuriUI["Monitor Juri<br/>(Grid 3x2 Zone A/B/C/D)"]
            RoundState["Round state<br/>(Ronde aktif dari Local App)"]
        end

        subgraph Backend["Go Backend (Vertical Slice Domains)"]
            Bindings["internal/bindings (Wails Facade)"]
            AuthDomain["internal/auth (Cloud Auth)"]
            ConfigDomain["internal/config (Settings/DPAPI)"]
            EngineDomain["internal/engine (Edge Gateway)"]
            PlayerDomain["internal/player (Driver LibVLC)"]
            RecDomain["internal/recording (Export)"]
        end

        subgraph NativeWin["Native Windows Window"]
            HWND["Child HWND Video Panes<br/>(Direct3D9 / DXVA2 Decoding)"]
        end
    end

    subgraph Cloud["cloud-app (Backend API :8080)"]
        CloudAPI["PostgreSQL + REST API"]
        S3Storage["Private S3 Object Storage"]
    end

    NVR -->|RTSP/TCP| MediaMTX
    MediaMTX --> RecEngine
    MediaMTX --> FFmpeg
    MediaMTX -->|RTSP/TCP Relay| HWND

    OperatorUI <-->|Wails RPC| Bindings
    JuriUI <-->|Wails RPC| Bindings
    RoundState <-->|Wails RPC| Bindings
    Bindings --> AuthDomain
    Bindings --> ConfigDomain
    Bindings --> EngineDomain
    Bindings --> PlayerDomain
    Bindings --> RecDomain

    PlayerDomain -->|Win32 API SetParent| HWND
    EngineDomain <-->|HTTP/WS Nonce| Edge
    AuthDomain <-->|HTTPS Bearer| CloudAPI
    RecEngine --> UploadWorker
    UploadWorker -->|Presigned Multipart| S3Storage
```

---

## 2. Struktur Modul Go Backend (Vertical Slice)

Setiap domain bisnis di `internal/` berdiri secara mandiri dengan tanggung jawab terfokus:
- **`internal/auth/`**: Mengelola sesi login Superadmin, Operator, dan Juri, token refresh aman, dan otorisasi hak akses terhadap cloud-app.
- **`internal/config/`**: Mengelola konfigurasi desktop, validasi URL, dan proteksi rahasia menggunakan Windows DPAPI (`CryptProtectData`).
- **`internal/engine/`**: Mengelola gateway komunikasi ke `local-app` (Edge), pertukaran nonce lokal, dan monitoring preview metrik audio via WebSocket.
- **`internal/player/`**: Mengontrol driver LibVLC dan window handle HWND Win32, kalkulasi koordinat dan clipping viewport saat dialog/modal aktif.
- **`internal/recording/`**: Menangani pengunduhan file rekaman lokal dan penyimpanan sesi otomatis dengan penamaan yang mudah dibaca manusia (*human-readable*).
- **`internal/bindings/`**: Titik integrasi Wails v3 yang mendelegasikan RPC frontend ke masing-masing usecase domain.
- **`internal/container/`**: Composition root yang menginisialisasi dependensi dan menghubungkan usecase dengan driver.

---

## 3. Struktur Frontend (Svelte 5 Runes)

Navigasi di [App.svelte](../frontend/src/App.svelte) menampilkan halaman sesuai role Cloud. Operator dan Superadmin berbagi grid kamera dan halaman Rekaman & Arsip. Superadmin juga dapat membuka Arsip Cloud dan pengaturan. Juri memakai grid 3×2 yang mengikuti penugasan zona ronde.

Kode frontend dikelompokkan berdasarkan domain di [frontend/src/lib/domains](../frontend/src/lib/domains). Handler Svelte menyimpan state UI. Adapter RPC di [shared/api.ts](../frontend/src/lib/shared/api.ts) meneruskan permintaan ke binding Go. Ronde dan timer antar-PC mengikuti sesi Local App melalui LAN. Data event dan peserta berasal dari Cloud. Rekaman lokal dibaca dari Local App dan arsip Cloud diakses melalui API media.
