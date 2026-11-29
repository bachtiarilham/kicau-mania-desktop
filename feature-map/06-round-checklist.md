# Checklist & Kontrol Ronde (Operator)

Dokumen ini mendefinisikan peta interaksi untuk halaman **Checklist & Kontrol Ronde** (`RoundChecklistPage`, `tab === "checklist"`), yang memusatkan kontrol Start/Stop ronde, daftar ronde hari ini, monitoring posisi & waktu rotasi juri, serta checklist verifikasi burung–gantangan–WhatsApp.

Jadwal ronde 10 menit dan sinkronisasi waktu Operator–Juri yang ditargetkan dijelaskan di [Aturan Ronde Operator dan Juri](./07-competition-round-flow.md).

---

## Fitur 6.1: Kontrol Siklus Ronde (Start, Stop, Reset, Pilih Sesi Cloud)

### 1. Nama & Fungsi Fitur
- **Nama Fitur:** Kontrol Ronde dan Timer Rotasi
- **Fungsi:** Memilih sesi lomba dari Cloud, memulai (*Start*) hitung mundur ronde (4 rotasi awal juri), menghentikan (*Stop*) ronde, dan membuka dialog penyimpanan rekaman (*Quick Save Modal*) serta *Time-Up Dialog*.

### 2. Cara User Mengakses Fitur
- Operator membuka **Checklist & Kontrol Ronde** dari menu samping.
- Terletak pada panel header atas (`OperatorHeader`).
- Jika Local App mendukung siaran ke web, centang **Siaran publik** sebelum memulai sesi yang akan ditayangkan. Superadmin menentukan kamera yang tersedia untuk siaran melalui Pengaturan Arena.

---

## Fitur 6.2: Checklist Ronde Hari Ini & Monitoring Posisi Rotasi Juri

### 1. Nama & Fungsi Fitur
- **Nama Fitur:** Today's Round Picker & Live Judge Position Matrix
- **Fungsi:**
  - Menampilkan daftar ronde dari Cloud Arena aktif lengkap dengan nama event, jenis burung/spesies, jadwal, dan tanda centang otomatis setelah ronde selesai.
  - Menampilkan posisi **4 Juri (`J1–J4`)** secara real-time: zona aktif saat ini (`Zona A/B/C/D`) dan jadwal setiap putaran. **Refresh** memuat ulang data peserta dan penugasan juri dari Cloud serta timer dari Local App.

---

## Fitur 6.3: Checklist Kesesuaian Burung, Gantangan & WhatsApp

### 1. Nama & Fungsi Fitur
- **Nama Fitur:** Gantangan Verification Checklist (Check / Uncheck)
- **Fungsi:** Memudahkan operator memeriksa kesesuaian burung pada setiap tiang gantangan (1–24), melihat nama pemilik, serta nomor **WhatsApp** tiap gantangan.

### 2. Interaksi yang Harus Dilakukan
1. Operator memilih ronde aktif.
2. Operator memeriksa baris gantangan `#01` s/d `#24` (nomor gantangan, zona, nama & kode burung, pemilik, nomor WhatsApp).
3. Gunakan tombol checkbox untuk melakukan **check / uncheck**, atau gunakan tombol **Check Semua** / **Uncheck Semua** dan kolom pencarian cepat.

### 3. Hasil yang Diharapkan
- Data peserta berasal dari pendaftaran Cloud untuk ronde terpilih. Peserta tanpa nomor slot tampil sebagai **Menunggu gantangan**. Checklist hanya dapat dicentang pada slot yang berisi peserta dan disembunyikan saat ronde berjalan. Status cek disimpan di desktop per ronde.
