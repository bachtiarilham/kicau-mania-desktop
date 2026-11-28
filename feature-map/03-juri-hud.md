# Feature Map: Monitor & HUD Dewan Juri (Grid 3x2)

Dokumen ini mendefinisikan peta interaksi untuk layar monitor dewan juri (`ZoneGrid3x2`), pemetaan rotasi rotasi ke zona penilaian (A, B, C, D), dan popup notifikasi pergantian rotasi.

Jadwal rotasi, checklist otomatis, dan sinkronisasi LAN yang ditargetkan dijelaskan di [Aturan Ronde Operator dan Juri](./07-competition-round-flow.md).

---

## Fitur 3.1: Matriks Kamera Juri (Grid 3x2)

### 1. Nama & Fungsi Fitur
- **Nama Fitur:** 6-Camera Grid Matrix (Zone View)
- **Fungsi:** Menampilkan 6 kamera gantangan sekaligus secara real-time yang sesuai dengan Zona tugas juri saat ini (misal Zona A: Gantangan 1–6).

### 2. Cara User Mengakses Fitur
- Pengguna dengan role **`juri`** otomatis masuk ke layar ini saat login.
- Pengguna dengan role **`admin`** dapat membuka tab **`Monitor Juri (Grid 3x2)`** pada bilah samping.

### 3. Keyboard Shortcut
- `1` s/d `6` : Membuka mode full-focus pada kamera gantangan ke-1 hingga ke-6 di grid aktif.
- `Esc` : Keluar dari mode full-focus kembali ke grid 3x2.

### 4. DOM Element / Selector yang Digunakan
| Elemen | Selector / ID | Tipe |
| :--- | :--- | :--- |
| Grid Container | `.grid.grid-cols-3.grid-rows-2`, `div[data-testid="juri-grid"]` | Grid Container |
| Slot Kamera Juri (1-6) | `div.camera-slot[data-slot-index]` | Camera Card |
| Badge Nomor Gantangan | `span.gantangan-pill`, `span:has-text("Gantangan")` | Visual Badge |
| Indikator Zona Aktif Juri | `header .judge-zone-indicator`, `span.font-bold:has-text("ZONA")` | Status Badge |
| Indikator Rotasi Saat Ini | `header .judge-rotasi-indicator`, `span:has-text("Rotasi")` | Status Badge |
| Countdown Timer Rotasi Juri | `header .judge-rotasi-countdown` | Display Timer |

### 5. Interaksi yang Harus Dilakukan
1. Dewan juri mengamati 6 burung di zonanya selama rotasi berjalan.
2. Juri dapat mengklik salah satu kotak gantangan untuk memperbesar fokus (*Single Bird Focus*).
3. Audio burung pada gantangan yang dipilih akan otomatis terdengar di headset juri.

### 6. Hasil yang Diharapkan
- Stream kamera RTSP/WebRTC ter-render dengan latensi sangat rendah (< 300ms).
- Nama burung, nomor gantangan, dan nama pemilik (jika terdaftar di cloud) muncul di header masing-masing slot video.

---

## Fitur 3.2: Rotasi Juri dan Notifikasi Zona

- Hitung mundur sisa ronde ada di panel kiri. Angka berwarna merah dan berdenyut selama ronde berlangsung.
- Bar progres tetap di atas grid dan mengikuti waktu dari Local App. Notifikasi **Zona A** hingga **Zona D** muncul selama 3,5 detik saat zona tugas berubah.
- Saat waktu habis, tampil **Ronde selesai**. Grid kamera ditutup dan tampil **Menunggu operator memulai ronde**. STOP lebih awal langsung mengembalikan juri ke layar tunggu.

---

## Fitur 3.3: Checklist Penilaian per Zona & Jadwal Waktu Otomatis

### 1. Nama & Fungsi Fitur
- **Nama Fitur:** Judge Zone Checklist & Auto-Scheduled Rotasi Windows
- **Fungsi:** Menampilkan daftar 4 zona penilaian (`A`, `B`, `C`, `D`) yang urutannya sudah ditentukan otomatis oleh sistem sesuai indeks juri (`J1–J4`), lengkap dengan rentang jam mulai–selesai tiap rotasi berdasarkan `startTime` ronde dan durasi rotasi.

### 2. Interaksi yang Harus Dilakukan
1. Juri melihat blok **Checklist Zona Anda** pada panel HUD di sisi kiri.
2. Sistem otomatis menyorot zona yang sedang aktif beserta rentang waktunya (misal `13:00–13:02:30`).
3. Juri dapat melihat centang otomatis pada setiap alokasi dua menit yang telah selesai.
