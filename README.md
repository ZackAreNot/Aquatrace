# AquaTrace

Platform web sampling air berbasis IoT yang menghubungkan alat ukur portabel (pH, TDS, suhu) dengan riwayat sampel berbasis sesi pada peta interaktif.

## Fitur Utama
- **Autentikasi & RBAC (`@convex-dev/auth`)**: peran Admin, Operator, dan Peninjau (read-only + ekspor CSV) dengan validasi hak akses di backend Convex.
- **Peta & Lokasi (Leaflet + OpenStreetMap)**: penandaan titik sampel lewat klik peta atau input koordinat, snapshot lokasi per sesi, rentang pemantauan opsional, arsip lokasi, dan tampilan daftar sebagai fallback.
- **Perangkat & Kalibrasi**: pemantauan status online/offline (batas 30 detik), status sensor pH/TDS/suhu, dan catatan kalibrasi terakhir.
- **Sampling Langsung & Aktuator**: state machine sesi (`Menunggu → Aktif → Mengakhiri → Selesai / Gagal / Terputus`), penguncian perangkat atomik, deduplikasi pembacaan `(sessionId, seq)`, grafik realtime (Recharts) + tabel aksesibel keyboard, catatan operator, serta kontrol aktuator (*Buang Sampel*) yang idempoten.
- **Riwayat, Ekspor CSV & Perbandingan**: filter multi-kriteria, ekspor CSV berstandar ISO (`+07:00`), dan perbandingan antar lokasi per parameter.
- **Simulator Perangkat Internal**: pengujian seluruh skenario (duplikat `seq`, sensor lepas, ACK telat, koneksi putus, tombol STOP fisik) selagi hardware ESP32 belum terhubung, dengan label **Simulasi**.
- **HTTP Actions Bridge-Ready**: endpoint `/api/iot/data`, `/api/iot/status`, `/api/iot/ack`, dan `/api/iot/commands/pending` siap dihubungkan ke Node.js MQTT Bridge + ESP32.

## Menjalankan Secara Lokal

```bash
npm install
npx convex dev
```

Di terminal terpisah, jalankan server frontend:

```bash
npm run dev
```

`npx convex dev` akan membuat file `.env.local` secara otomatis berisi `CONVEX_DEPLOYMENT`, `VITE_CONVEX_URL`, dan `VITE_CONVEX_SITE_URL` untuk mesin lokal Anda.

## Alur Branch & Deployment ke Vercel

Repositori ini menggunakan dua branch utama:
- **`dev`**: branch kerja harian developer (terhubung ke Convex dev deployment).
- **`main`**: branch production yang otomatis di-deploy ke **Vercel Production** (terhubung ke Convex production deployment).

Pengaturan Vercel:
1. Production Branch diatur ke **`main`**.
2. Pada environment **Production**, atur `CONVEX_DEPLOY_KEY` (production deploy key Convex) sehingga `vercel.json` otomatis menjalankan `npx convex deploy --cmd 'npm run build'`.
3. Pada environment **Preview** (`dev`), atur `VITE_CONVEX_URL` mengarah ke dev deployment agar branch `dev` tidak menyentuh database production.
4. Untuk integrasi MQTT Bridge di masa depan, atur environment variable `BRIDGE_SERVICE_TOKEN` pada dashboard Convex Production.
