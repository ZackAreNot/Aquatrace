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

## Ringkasan AI sesi

Atur `ARILO_API_KEY` melalui **Settings → Environment Variables** pada deployment Convex yang digunakan. AquaTrace memanggil model `glm-5.3-flash` di Arilo dari server.

Di **Riwayat → Detail sesi**, kesimpulan untuk sesi selesai menampilkan rerata pH, TDS, dan suhu serta interpretasi karakter sampel, perbandingan pH untuk habitat air tawar, dan status kelayakan minum yang belum terverifikasi. Persentase dihitung dari pembacaan valid untuk tiap sensor. Operator atau Admin dapat memilih **Analisis dengan AI** setelah Arilo dikonfigurasi. GLM 5.3 Flash menyusun kesimpulan dan menjelaskan arti pH, TDS, serta suhu dari statistik agregat sesi. Arahan untuk minum dan berenang ditampilkan dengan acuan kesehatan publik. Angka dalam narasi diisi server dari pembacaan valid. Hasilnya tersimpan dan bisa dibaca Peninjau.

## Alur Branch & Deployment ke Vercel

Repositori ini menggunakan dua branch utama:
- **`dev`**: branch kerja harian developer (terhubung ke Convex dev deployment).
- **`main`**: branch production yang otomatis di-deploy ke **Vercel Production** (terhubung ke Convex production deployment).

Pengaturan Vercel:
1. Production Branch diatur ke **`main`**.
2. Pada environment **Production**, atur `CONVEX_DEPLOY_KEY` (production deploy key Convex) sehingga `vercel.json` otomatis menjalankan `npx convex deploy --cmd 'npm run build'`.
3. Pada environment **Preview** (`dev`), atur `VITE_CONVEX_URL` mengarah ke dev deployment agar branch `dev` tidak menyentuh database production.
4. Atur environment variable `BRIDGE_SERVICE_TOKEN` pada dashboard Convex (dev dan Production) agar MQTT Bridge dapat memanggil endpoint `/api/iot/*`.

## MQTT Bridge (`bridge/`)

Proses Node.js kecil yang menjembatani broker MQTT (EMQX Cloud Serverless, TLS port 8883) dengan HTTP Actions Convex. Convex tidak dapat memegang koneksi MQTT persisten, sehingga bridge ini wajib berjalan sebagai proses terpisah.

```bash
cd bridge
npm install
cp .env.example .env        # isi MQTT_URL, CONVEX_SITE_URL
printf '%s' '<password aquatrace-bridge>' > broker.txt
chmod 600 broker.txt
printf '%s' '<BRIDGE_SERVICE_TOKEN>' > service-token.txt
chmod 600 service-token.txt
npm start
```

`broker.txt`, `service-token.txt`, dan `.env` bersifat rahasia dan sudah di-ignore git. Sertifikat CA broker ada di `bridge/certs/emqxsl-ca.crt`.

Alur data:
- **Perangkat → platform**: subscribe `aquatrace/+/data`, `aquatrace/+/status`, `aquatrace/+/ack` lalu POST ke `/api/iot/data`, `/api/iot/status`, `/api/iot/ack`. `deviceId` selalu diambil dari topic, bukan dari payload.
- **Platform → perangkat**: polling `GET /api/iot/commands/pending` (tanpa parameter, mencakup semua perangkat) setiap `COMMAND_POLL_MS`, lalu publish ke `aquatrace/<deviceId>/command`. Polling diserialisasi (tidak boleh tumpang tindih) dan dilewati selama koneksi MQTT terputus agar perintah tidak ditandai `sent` tanpa bisa dikirim.
- **Sinkronisasi ulang (PRD §9)**: setiap kali koneksi MQTT tersambung (termasuk setelah terputus), bridge langsung polling perintah. Backend menandai perintah kedaluwarsa saat polling, sehingga hanya perintah yang masih berlaku yang dikirim ulang; penyelarasan sesi dilakukan backend saat heartbeat perangkat berikutnya diterima.

Uji tanpa hardware:

```bash
node test-publish.js status   # perangkat menjadi online
node test-publish.js data     # butuh TEST_SESSION_ID dari sesi aktif
```

Bridge harus dijalankan pada host yang selalu aktif (VPS laboratorium atau Fly.io). Layanan free tier seperti Render web service akan tidur setelah idle dan memutus koneksi MQTT.
