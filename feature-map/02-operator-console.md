# Live Streaming 24 Gantangan

Operator dan Superadmin membuka **Live Streaming 24 Gantangan** dari menu desktop. Pilih **Semua (24 Kamera)** untuk melihat seluruh grid, atau pilih Zona A–D untuk melihat enam kamera dalam zona tersebut. Buka sorotan dari kartu kamera untuk tampilan yang lebih besar. **Kamera Umum Arena** tersedia jika channel itu dikonfigurasi di Local App.

Video desktop diambil melalui jalur RTSP arena dan diputar oleh libVLC. Grid ini juga menampilkan nama dan sisa waktu ronde saat konteks ronde tersedia. Operator mengatur ronde, timer, dan perekaman melalui [Checklist & Kontrol Ronde](06-round-checklist.md). Ekspor video yang sudah direkam tersedia melalui [Rekaman & Arsip](04-recordings-and-whatsapp.md).

Siaran ke web diatur terpisah. Superadmin memilih kamera publik melalui **Pengaturan Arena**. Operator dapat mengaktifkan **Siaran publik** sebelum mulai sesi saat Local App mendukungnya. Lihat [pengaturan arena dan siaran publik](05-desktop-settings.md).

Implementasi grid berada di [OperatorDashboard](../frontend/src/lib/domains/operator/components/operator-dashboard.svelte).
