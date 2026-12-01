# AquaTrace

**Product Requirements Document untuk platform sampling air berbasis IoT**

Versi 1.0  |  1 Desember 2026  |  Rancangan untuk final project IoT

AquaTrace menghubungkan satu alat ukur portabel dengan riwayat sampel pada peta. Operator memilih titik asal air, menjalankan pengukuran, lalu menyimpan hasil. Ketika kembali ke titik yang sama, tim dapat melihat apa yang berubah, kapan perubahan terjadi, dan perangkat mana yang melakukan pengukuran.

## 1. Tujuan dan batas pengukuran

Masalah yang diselesaikan adalah hilangnya konteks pengukuran. Angka pH yang dicatat di papan tulis sulit dibandingkan seminggu kemudian jika lokasi, waktu, perangkat, atau kondisi pengukurannya berbeda. Satuan kerja AquaTrace adalah sesi: satu perangkat mengukur satu sampel untuk satu lokasi dalam satu rentang waktu.

Pengguna utama adalah mahasiswa atau petugas laboratorium yang mengambil dan mengukur sampel. Dosen atau anggota tim peninjau membutuhkan riwayat dan perbandingan untuk menilai hasil. Identitas lokasi mengikuti titik asal sampel yang dipilih operator, termasuk ketika air dibawa ke meja uji.

Probe E-201-C dengan modul PH-4502C membaca pH. TDS Meter V1.0 memperkirakan total padatan terlarut dalam ppm. DS18B20 waterproof mengukur suhu air dalam °C dan menyediakan masukan untuk kompensasi TDS. Pemeriksaan kelayakan air minum, kontaminan tertentu, dan kualitas mikrobiologi memerlukan pengujian tersendiri.

### Target keberhasilan demo

Target berikut adalah usulan uji penerimaan tim, bukan hasil pengujian. Demo menggunakan satu ESP32 fisik, tiga titik lokasi, dan minimal dua sesi pada satu titik. Data simulasi boleh dipakai untuk mengembangkan web dan harus diberi label sebelum ditampilkan.

| Ukuran | Cara menyatakan lulus |
| --- | --- |
| Ketertelusuran | Seluruh sesi selesai memiliki lokasi, perangkat, operator, waktu mulai dan selesai, serta ringkasan yang bisa dibuka kembali. |
| Pembaruan langsung | Dalam uji jaringan stabil dengan 30 kiriman, setidaknya 29 tampil di dashboard dalam 5 detik sejak bridge menerima pesan. Gunakan log bridge dan waktu render pada mesin uji dengan jam tersinkron. |
| Integritas hasil | Mengirim ulang 10 pesan dengan kunci pembacaan yang sama tidak menambah jumlah baris unik. Nilai dan jumlah baris pada ekspor cocok dengan data sesi. |
| Kontrol perangkat | Setiap perintah Mulai dan Akhiri menampilkan konfirmasi dari perangkat atau pesan gagal. Menekan tombol dua kali tetap menghasilkan satu sesi aktif. |

## 2. Pengguna dan cakupan rilis

Operator yang sudah masuk dapat mengelola titik, memilih perangkat, mengontrol sesi, menulis catatan, dan mengekspor hasil. Peninjau dapat melihat dashboard, membuka riwayat, membandingkan lokasi, dan mengunduh hasil. Tim teknis mendaftarkan perangkat dan mengelola kredensial di backend. Hak akses diperiksa pada fungsi backend.

Wajib untuk demo: peta lokasi manual, daftar perangkat dan status koneksi, kontrol sesi dari web, pembacaan live, riwayat, tren, perbandingan, serta ekspor CSV. Satu perangkat cukup untuk rilis awal. Web harus tetap membedakan ID perangkat agar data dari perangkat kedua dapat ditambahkan kemudian.

Aktuator termasuk kebutuhan dari dosen. Jenis aktuator masih terbuka dan wajib dipilih sebelum rancangan casing dikunci. Layar OLED bersifat opsional. GPS otomatis, analisis AI, pengolahan air, dan pengoperasian banyak organisasi berada di luar rilis ini.

## 3. Alur operator dan halaman web

Contoh penggunaan: operator mengambil air dari Danau Kampus, memberi label pada wadah, lalu memilih pin Danau Kampus di web. Setelah memeriksa status perangkat dan kalibrasi, ia mencelupkan probe dan menekan Mulai. Ketika pembacaan sudah stabil, ia menekan Akhiri, memeriksa ringkasan, lalu membilas probe sesuai petunjuk perangkat sebelum berganti sampel.

| Halaman | Informasi dan tindakan utama |
| --- | --- |
| Dashboard | Tampilkan perangkat terhubung, sesi aktif, waktu pembaruan terakhir, dan sesi terbaru. Pada penggunaan pertama, arahkan operator untuk menambah lokasi. |
| Peta dan lokasi | Pilih pin untuk melihat nama, koordinat, hasil sesi terakhir, dan riwayat. Tambah titik dengan klik peta atau input koordinat. Sediakan daftar lokasi sebagai alternatif jika peta gagal dimuat. |
| Perangkat | Tampilkan ID unik, waktu terakhir terhubung, status sensor, versi firmware bila tersedia, dan catatan kalibrasi terakhir. Tunjukkan perangkat yang sedang dipakai. |
| Sampling langsung | Tampilkan lokasi, perangkat, tombol Mulai/Akhiri, pH, TDS, suhu, satuan, waktu pembacaan, dan grafik per parameter. Tunjukkan perbedaan antara menunggu perangkat dan sedang mengukur. |
| Riwayat dan detail | Filter menurut lokasi, perangkat, status, atau rentang tanggal. Detail sesi memuat catatan operator, grafik waktu, jumlah data valid, ringkasan, dan unduhan CSV. |
| Perbandingan | Pilih dua atau lebih lokasi dan periode yang sama. Tampilkan nilai sesi, tanggal, dan jumlah sesi. Pilih satu parameter dan satuan untuk setiap grafik agar skala mudah dibaca. |

## 4. Persyaratan fungsional

ID kebutuhan dipakai saat membagi pekerjaan dan mencatat hasil uji. Semua kebutuhan di bawah masuk rilis demo. AT-10 memiliki ketergantungan pada keputusan jenis aktuator.

| ID | Kebutuhan | Kriteria penerimaan |
| --- | --- | --- |
| AT-01 | Akun dan peran | Peninjau tidak dapat memulai sesi atau mengubah lokasi, termasuk lewat pemanggilan backend langsung. |
| AT-02 | Lokasi sampel | Nama dan koordinat wajib valid. Lokasi yang sudah memiliki sesi dapat diarsipkan; riwayatnya tetap bisa dibuka. |
| AT-03 | Kesiapan perangkat | Mulai tersedia jika lokasi terpilih, perangkat online, tidak sedang dipakai, dan operator berwenang. |
| AT-04 | Kontrol sesi | Perangkat mengonfirmasi Mulai dan Akhiri. Perintah berulang memakai ID yang sama; dua operator tidak bisa mengambil perangkat yang sama secara bersamaan. |
| AT-05 | Pengukuran live | Setiap pembacaan menampilkan waktu dan kualitas tiap parameter. Sensor yang terlepas ditandai gagal; parameter lain yang valid tetap bisa ditampilkan. |
| AT-06 | Riwayat dan tren | Setelah halaman ditutup dan dibuka kembali, sesi yang sama dapat ditemukan lewat lokasi dan tanggal. Grafik memakai waktu ukur, termasuk setelah koneksi pulih. |
| AT-07 | Ringkasan dan perbandingan | Ringkasan menyimpan nilai akhir valid, min–maks, dan jumlah data valid per parameter. Perbandingan menggunakan statistik yang sama dan menandai data kosong. |
| AT-08 | Ekspor CSV | Satu file per sesi berisi waktu ukur, waktu terima, lokasi, ID perangkat/sesi, nomor urut, pH, TDS (ppm), suhu (°C), dan status kualitas. Nilai hilang dikosongkan. |
| AT-09 | Kalibrasi dan interpretasi | Operator dapat melihat waktu dan catatan kalibrasi terakhir. Label di luar rentang hanya muncul jika rentang pemantauan telah ditetapkan; tampilkan parameter dan rentang pemicunya. |
| AT-10 | Aktuator | Operator dapat melihat status perintah fisik. Perintah yang sudah dijalankan tidak memicu gerakan kedua saat dikirim ulang. Uji mekanis mengikuti opsi yang disetujui. |

## 5. Aturan sesi dan mutu data

Usulan awal untuk demo: kirim satu paket berisi tiga parameter setiap 5 detik saat sesi aktif, dan heartbeat setiap 10 detik. Tandai perangkat offline setelah 30 detik tanpa heartbeat atau telemetri. Angka ini perlu diuji di jaringan demo. Ketika data terlambat, pertahankan waktu pengukuran asli dan tampilkan waktu pembaruan terakhir.

| Status sesi | Pemicu dan perilaku |
| --- | --- |
| Menunggu | Backend memesan perangkat dan mencatat perintah Mulai. Angka dari sesi lama tidak tampil sebagai pembacaan baru. |
| Aktif | ESP32 mengonfirmasi ID sesi. Backend menerima pembacaan yang sesuai dengan sesi dan perangkat tersebut. Tutup tab atau muat ulang halaman tidak menghentikan sesi. |
| Mengakhiri | Operator menekan Akhiri. Backend mengirim perintah berhenti dan menunggu konfirmasi. Jika konfirmasi terlambat, tampilkan status tertunda dan sediakan coba lagi. |
| Selesai | Perangkat mengonfirmasi berhenti. Backend menghitung ringkasan dan melepas perangkat. Sesi dengan nol pembacaan valid tetap tercatat dengan keterangan hasil tidak tersedia. |
| Gagal atau terputus | Usulan batas tunggu konfirmasi 15 detik. Mulai yang kedaluwarsa ditolak perangkat. Jika perangkat terputus di tengah sesi, tandai koneksi terputus, pertahankan data, dan minta sinkronisasi sebelum menerima sesi baru. |

Nilai akhir menggunakan pembacaan valid terakhir per parameter sebelum sesi ditutup. Waktu setiap nilai ditampilkan bila berbeda. Operator menuliskan apakah pembacaan sudah stabil. Nilai valid secara format belum membuktikan stabilitas atau akurasi sensor. Pembacaan gagal, hilang, atau di luar kemampuan alat tidak masuk ringkasan; nilai yang valid tetapi di luar rentang pemantauan tetap ditampilkan dan ditandai.

Tombol fisik Stop menghentikan pengukuran lokal dan mengirim status ke platform. Start fisik hanya berlaku bila lokasi dan sesi sudah disiapkan dari web. Reset mengembalikan perangkat ke kondisi siap setelah rekonsiliasi status dengan backend. Riwayat yang sudah tersimpan tetap tersedia.

## 6. Arsitektur dan deployment

Web menggunakan React, Vite, dan TypeScript di Vercel. Leaflet menampilkan titik pada peta OpenStreetMap dengan atribusi yang sesuai. Recharts menampilkan grafik. Convex menjalankan fungsi backend, menyimpan data, dan mengirim pembaruan ke halaman yang berlangganan. Kredensial produksi hanya disimpan di lingkungan server.

Saat demo, broker Mosquitto dan program penghubung Node.js dengan MQTT.js berjalan di laptop tim. ESP32 dan laptop berada di jaringan Wi-Fi yang sama. Laptop memerlukan internet untuk berkomunikasi dengan Convex Cloud. Untuk operasi berkelanjutan, pindahkan broker dan program penghubung ke server yang selalu aktif. Dashboard di Vercel dapat diakses meski perangkat offline.

Jalur data. ESP32 menerbitkan pembacaan ke broker. Program penghubung meneruskan paket ke HTTP Action Convex melalui HTTPS dan autentikasi layanan. Backend memeriksa identitas perangkat, skema muatan, dan sesi sebelum menyimpan data. React berlangganan pada sesi yang sedang dibuka.

Jalur kontrol. Fungsi Convex menerima permintaan operator dan mencatat perintah. Program penghubung mengambil perintah tertunda, menerbitkannya lewat MQTT, lalu mencatat konfirmasi ESP32. Perintah kedaluwarsa atau milik sesi lama diabaikan. Antarmuka membedakan perintah terkirim, aksi dikonfirmasi firmware, dan kegagalan.

### Kontrak pesan untuk integrasi

Gunakan awalan topik aquatrace/{deviceId}/. Empat akhiran berikut merupakan kontrak yang diusulkan agar tim firmware dan web bisa bekerja paralel.

| Akhiran | Arah | Isi minimum |
| --- | --- | --- |
| data | Alat ke bridge | sessionId, seq, measuredAt, ph, tdsPpm, temperatureC, dan kualitas tiap parameter. Data gagal bernilai null. |
| status | Alat ke bridge | deviceId, status koneksi, sesi aktif bila ada, dan kondisi sensor. Backend mencatat waktu diterima. |
| command | Bridge ke alat | commandId, sessionId, action, dan expiresAt. Aksi awal adalah START dan FINISH. Aksi aktuator ditetapkan setelah mekanismenya dipilih. |
| ack | Alat ke bridge | commandId, sessionId, hasil accepted/completed/failed, serta alasan bila gagal. Perubahan status sesi menggunakan konfirmasi yang sesuai. |

Contoh muatan data simulasi

```json
{
  "sessionId": "S-001",
  "seq": 12,
  "measuredAt": "2026-12-01T03:15:00Z",
  "ph": 6.82,
  "tdsPpm": 320,
  "temperatureC": 28.4,
  "quality": {
    "ph": "valid",
    "tds": "valid",
    "temperature": "valid"
  }
}
```

## 7. Model data Convex

Relasi utama: satu lokasi memiliki banyak sesi. Satu sesi terikat pada satu perangkat dan memiliki banyak pembacaan. Salin nama dan koordinat lokasi saat sesi dibuka agar perubahan titik pada masa depan tidak mengubah konteks historis.

| Tabel | Data yang disimpan | Akses utama |
| --- | --- | --- |
| locations | Nama, koordinat, keterangan, status arsip. | Menampilkan pin dan pilihan titik. |
| devices | ID perangkat, label, lastSeenAt, status, sesi aktif, catatan kalibrasi dan waktu kalibrasi per sensor. | Pencarian ID unik dan status kesiapan. |
| samplingSessions | ID perangkat/lokasi, snapshot lokasi, operatorId, status, startedAt, endedAt, catatan dan ringkasan. | Indeks lokasi + waktu dan perangkat + status. |
| readings | sessionId, seq, dua timestamp, pH, TDS, suhu, quality dan sumber waktu. | Indeks sesi + seq untuk deduplikasi, sesi + waktu untuk grafik. |
| deviceCommands | ID perintah, perangkat/sesi, aksi, pembuat, kedaluwarsa, status pengiriman, hasil/galat. | Antrean per perangkat; pencocokan ACK dengan commandId. |

Tambahan terhadap empat tabel inti adalah deviceCommands agar percobaan ulang dan konfirmasi bisa ditelusuri. Gunakan identitas akun terautentikasi untuk operatorId. Periksa duplikat dan tulis pembacaan dalam satu transaksi. Simpan waktu dalam UTC dan tampilkan WIB pada web; CSV menggunakan timestamp ISO dengan zona waktu eksplisit.

## 8. Aktuator dan perubahan perangkat

Kebutuhan dosen adalah penambahan aktuator. Kandidat untuk uji awal adalah servo pembuka saluran buang. Setelah sesi tersimpan, operator menekan Buang Sampel. Servo membuka penjepit selang agar air mengalir ke wadah penampung, kemudian menutupnya kembali. Selama sesi aktif, tombol buang dinonaktifkan dan firmware menolak perintah buang.

Sebelum tim mengunci pilihan, pastikan apakah dosen menghendaki aksi fisik dari perintah web atau aksi otomatis akibat hasil sensor. Servo buang memenuhi skenario pertama. Untuk skenario kedua, kandidat yang telah dibahas adalah pengarah sampel untuk pemeriksaan ulang saat parameter melewati rentang pemantauan yang disepakati.

Penerimaan kandidat servo buang: pada tiga siklus uji, wadah menahan air selama pengukuran, perintah buang berulang hanya menjalankan satu siklus, dan kehilangan koneksi tidak membuka saluran. Pemeriksaan aliran dan kebocoran dilakukan secara visual. Tanpa sensor posisi atau volume, dashboard hanya mengonfirmasi siklus perintah; operator memeriksa apakah wadah sudah kosong.

## 9. Keandalan dan penggunaan di lapangan

Konektivitas. Bila bridge offline, web tetap menyediakan hasil tersimpan dan membatasi kontrol perangkat. Saat tersambung lagi, bridge meminta status perangkat, menyelaraskan sesi, lalu hanya mengirim ulang perintah yang masih berlaku. Untuk MVP, kehilangan pembacaan saat putus jaringan diperbolehkan jika celah terlihat di grafik; sistem tidak mengarang titik pengganti.

Kualitas pembacaan. Tim mencatat tanggal kalibrasi pH dengan buffer, acuan uji TDS, pembanding suhu, dan selisih hasil. Ambang akurasi numerik ditetapkan setelah modul, alat referensi, dan prosedur uji disepakati. Jika jam ESP32 belum tersinkron, beri tanda pada data yang menggunakan waktu terima sebagai perkiraan.

Keamanan akses. Setiap perangkat hanya dapat menerbitkan data dan membaca perintah pada topiknya. Bridge memakai kredensial layanan sendiri. Fungsi kontrol memeriksa peran pengguna dan perangkat tujuan. Deploy key Convex disimpan pada environment produksi Vercel; variabel publik frontend hanya memuat konfigurasi klien.

Keterbacaan. Dashboard dapat dipakai dari laptop dan ponsel. Semua nilai menampilkan satuan dan waktu. Status memakai teks selain warna. Grafik disertai tabel angka yang bisa diakses dengan keyboard. Data kosong, kegagalan jaringan, dan pembacaan nol memiliki tampilan yang berbeda.

## 10. Rencana pengerjaan dan anggaran

| Minggu | Penanggung jawab | Hasil yang dapat ditunjukkan |
| --- | --- | --- |
| 1 | Seluruh tim | Tetapkan aktuator, alur sampling, skema pesan, anggaran revisi, dan penanggung jawab. |
| 2–3 | Hardware dan firmware | Setiap sensor terbaca; hasil kalibrasi dicatat. Uji mekanisme aktuator terpisah sebelum merancang casing final. |
| 4 | Hardware dan firmware | Rakit casing, dudukan probe, dan aktuator terpilih. Tunjukkan satu siklus pengukuran serta aksi fisik. |
| 5 | Backend dan IoT | Broker, bridge, dan fungsi Convex bertukar pesan uji. START/FINISH menerima ACK; data duplikat tersaring. |
| 6 | Frontend dan backend | Web Vercel membuka peta, memilih lokasi, dan menampilkan hasil sensor dari satu sesi fisik. |
| 7 | Seluruh tim | Integrasikan riwayat, perbandingan, CSV, kontrol aktuator, dan penanganan koneksi putus. |
| 8 | Seluruh tim dan penguji | Jalankan uji penerimaan, simpan bukti, dokumentasikan setup, dan latih demo dengan perangkat fisik. |

Acuan proposal untuk satu unit adalah Rp508.000: elektronik Rp363.000, pelindung dan instalasi Rp70.000, serta perlengkapan dan kalibrasi Rp75.000. Infrastruktur Rp0 pada proposal mengasumsikan pemakaian fasilitas yang tersedia. Biaya aktuator, mekanisme, dan penyesuaian catu daya perlu ditambahkan setelah pemilihan komponen. Biaya hosting aktual bergantung pada pemakaian dan paket yang dipilih.

## 11. Uji penerimaan dan keputusan terbuka

| Uji | Langkah pengujian | Bukti kelulusan |
| --- | --- | --- |
| U-01 · Sesi nyata | Ukur sampel berlabel Danau Kampus. Muat ulang halaman saat sesi aktif, lalu akhiri. | ID sesi tetap sama, hasil tersimpan pada titik yang benar, dan perangkat kembali siap. |
| U-02 · Antarwaktu | Ukur ulang lokasi pertama dan ukur dua lokasi lain. Buka filter dan perbandingan. | Dua sesi satu lokasi dapat dibedakan menurut waktu; tiga lokasi dapat ditelusuri dari pin. |
| U-03 · Integritas | Kirim ulang 10 pesan, lepaskan satu sensor, dan sampaikan pesan dari ID sesi yang salah. | Jumlah record unik konsisten, nilai gagal kosong, sesi lain tidak tercampur. |
| U-04 · Koneksi | Putuskan bridge saat sesi aktif, buka riwayat, lalu sambungkan lagi. | Web menampilkan data terakhir dengan waktu, celah terlihat, sesi kembali sinkron sebelum kontrol dibuka. |
| U-05 · Kendali | Dua operator mencoba Mulai bersamaan. Ulangi perintah saat ACK terlambat. | Hanya satu sesi aktif dan satu aksi berlaku. Tampilan menunjukkan menunggu, sukses, atau gagal. |
| U-06 · Akses dan CSV | Coba kontrol memakai akun peninjau. Ekspor sebuah sesi dan cocokkan setiap baris dengan detailnya. | Kontrol ditolak backend. Jumlah, nilai, satuan, dan waktu dalam CSV sesuai. |
| U-07 · Aktuator | Jalankan skenario aktuator yang disetujui. Uji perintah berulang dan perilaku saat koneksi putus. | Tim merekam respons fisik, status yang benar pada dashboard, serta hasil uji mekanis. |
| U-08 · Pembaruan live | Jalankan uji 30 kiriman pada jaringan demo sambil merekam selisih waktunya. | Sedikitnya 29 kiriman memenuhi target 5 detik; laporkan hasil terukur, kondisi jaringan, dan jumlah yang terlambat. |

Keputusan sebelum perakitan: dosen dan tim menetapkan jenis aktuator serta menerima perubahan RAB. Sebelum uji lapangan: tim hardware menetapkan prosedur kalibrasi, toleransi pembanding, dan rentang pemantauan per konteks. Sebelum demo: tim backend menetapkan metode login, akun peninjau, serta siapa yang menyalakan laptop broker dan bridge.

Rilis demo dinyatakan siap setelah satu alur fisik lengkap berhasil dari pemilihan titik hingga ekspor hasil, topik MQTT cocok dengan firmware, dan seluruh uji wajib memiliki bukti. Simpan CSV contoh, log waktu, catatan kalibrasi, serta rekaman aksi aktuator bersama dokumentasi tim.

### Acuan proyek

[Proposal AquaTrace — Final Project IoT 2026](https://docs.google.com/document/d/1YzXEM584H-xpuMKC6dylsP__axZkkK-WHdSLZLNJ5Og/edit)

[Convex — integrasi deployment dengan Vercel](https://docs.convex.dev/production/hosting/vercel)

[Convex — HTTP Actions untuk penerimaan data](https://docs.convex.dev/functions/http-actions)
