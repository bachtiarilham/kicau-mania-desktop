# Login dan pemilihan ronde di desktop

Desktop memulihkan sesi Cloud saat dibuka. Jika sesi perlu diperbarui, isi **Email Akun** dan **Kata Sandi**, lalu pilih **Masuk ke Sistem**. Preset **Auto: Operator** dan **Auto: Juri** mengisi akun mock. **Auto: Superadmin** memakai kredensial yang sudah disiapkan untuk profil Windows dan server yang sama.

Desktop memilih scope Cloud yang didukung dengan prioritas Superadmin global. Setelah login, Superadmin dan Operator dapat membuka **Live Streaming 24 Gantangan** serta **Rekaman & Arsip**. Operator menjalankan ronde dari **Checklist & Kontrol Ronde**. Juri langsung masuk ke monitor penilaian 3×2. Lihat [akses per role](README.md).

Untuk mengubah Cloud API, API arena, atau RTSP, klik **Ubah** di bagian server pada halaman login. Jika alamat API arena berubah, jalankan ulang desktop agar koneksi baru digunakan.

Go menyimpan sesi Cloud pada Windows dengan DPAPI. Penyimpanan browser lokal berisi profil sesi desktop seperti nama, role, dan arena. Saat memulihkan sesi desktop, aplikasi memeriksa identitas dan role melalui Cloud.

Operator memilih ronde dari daftar di **Checklist & Kontrol Ronde**. Data peserta dan penugasan juri berasal dari Cloud. Juri mengikuti ronde aktif dan waktu ronde dari Local App melalui LAN. Lihat [panduan checklist](06-round-checklist.md) dan [aturan ronde](07-competition-round-flow.md).
