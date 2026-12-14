# PRD — EZUnfollow

**Tagline:** Smart Social Cleanup
**Status:** v1.0 (rilis awal, menunggu tinjauan)
**Bahasa produk:** Bahasa Indonesia dan English

---

## 1. Ringkasan

EZUnfollow adalah aplikasi web yang membantu pemilik akun Instagram merapikan koneksinya: melihat siapa yang tidak follow back, siapa yang belum di-follow balik, akun mana yang jarang diajak berinteraksi menurut data yang tersedia, lalu menjalankan proses bersih-bersih secara terarah.

Seluruh analisis memakai **file ekspor resmi Instagram** (Meta Accounts Center → *Download your information*) yang diproses **sepenuhnya di browser pengguna**. Aplikasi tidak pernah login ke Instagram, tidak meminta password, dan tidak mengirim data ke server mana pun.

## 2. Masalah

1. Instagram tidak menyediakan daftar "siapa yang tidak follow back".
2. Aplikasi pihak ketiga yang menawarkan fitur ini umumnya meminta login Instagram, memakai API privat atau scraping, sehingga akun berisiko diblokir dan kredensial berisiko bocor.
3. Setelah tahu siapa yang tidak follow back, pengguna tidak punya alur kerja yang rapi untuk meninjau satu per satu, melindungi akun penting, dan mencatat apa yang sudah dibersihkan.

## 3. Tujuan

| # | Tujuan | Ukuran keberhasilan |
|---|--------|---------------------|
| G1 | Analisis followers/following akurat dari ekspor resmi | Perhitungan lolos tes unit pada fixture ZIP, JSON, dan HTML |
| G2 | Privasi mutlak | Nol permintaan jaringan ke pihak ketiga selama pemakaian (diuji end-to-end) |
| G3 | Alur bersih-bersih yang aman | Tidak ada tindakan otomatis di Instagram; setiap status "sudah di-unfollow" lahir dari konfirmasi pengguna |
| G4 | Jujur terhadap data | Saat data tidak ada, tampil "Data Tidak Tersedia" — bukan angka karangan |
| G5 | Nyaman di semua perangkat | Lolos tes responsif desktop, tablet, dan mobile |

EZUnfollow tidak memasang analitik. Keberhasilan diukur lewat tes otomatis dan tinjauan manual, bukan pelacakan pengguna.

## 4. Bukan tujuan

- **Tidak** melakukan unfollow, remove follower, atau mute secara otomatis.
- **Tidak** login ke Instagram dan tidak memakai API privat, scraping, session cookie, password, atau OTP.
- **Tidak** mengakali batasan (rate limit) Instagram.
- **Tidak** membaca atau mengendalikan algoritma feed Instagram secara real-time.
- **Tidak** memakai database eksternal, backend, atau API berbayar.
- **Tidak** menampilkan iklan dan tidak memakai pelacak pihak ketiga.
- **Tidak** menyediakan mode gelap (rilis ini khusus light mode).

## 5. Pengguna sasaran

- **Pemilik akun pribadi** yang ingin daftar following lebih relevan.
- **Kreator dan pemilik usaha kecil** yang ingin memantau perubahan follower dari waktu ke waktu.
- **Pengguna yang peduli privasi** dan menolak memberikan password ke aplikasi pihak ketiga.

## 6. Prinsip produk

1. **Lokal lebih dulu.** File dibaca, diurai, dan disimpan di perangkat (IndexedDB).
2. **Manusia yang memutuskan.** Aplikasi menyusun analisis dan antrean; tindakan di Instagram dilakukan pengguna sendiri.
3. **Jujur terhadap data.** Tidak ada skor interaksi karangan. Ketiadaan data tidak dianggap bukti bahwa sebuah akun tidak pernah berinteraksi.
4. **Rapi dan tegas.** Antarmuka hitam-putih dengan aksen neon yang minimalis, tanpa iklan, mudah dibaca.

## 7. Ruang lingkup fitur

Navigasi: Dashboard · Import Data · Followers · Following · Not Following Back · Mutual Followers · Interaction Analyzer · Cleanup Manager · Feed Manager · History · Settings.

### 7.1 Dashboard
- Kartu ringkasan: total followers, following, mutual, **tidak follow back** (kamu ikuti, mereka tidak mengikuti), **belum kamu follow balik** (mengikuti kamu, belum kamu ikuti), **unfollower terbaru**, dan **follower baru** (dua terakhir dari perbandingan snapshot).
- Grafik perubahan followers/following antar-snapshot.
- Waktu impor terakhir.
- Unduh hasil analisis (JSON/CSV).
- Empty state yang mengarahkan ke Import Data, plus tombol data contoh sintetis.

**Kriteria terima:** angka cocok dengan perhitungan himpunan pada data impor; unfollower/follower baru hanya muncul bila ada ≥ 2 snapshot, selain itu tampil keterangan yang jelas.

### 7.2 Instagram Data Import
- Menerima **ZIP**, **JSON**, dan **HTML** dari ekspor resmi Instagram.
- Drag and drop serta pemilih file; beberapa file sekaligus.
- Mendukung `followers_1.json`, `followers_2.json`, … dan `following.json` (serta padanan `.html`).
- Deteksi struktur otomatis dan validasi per file, dengan pesan kesalahan yang spesifik.
- Normalisasi username (huruf kecil, tanpa `@`, tanpa URL) dan penghapusan duplikat.
- Membaca data interaksi bila tersedia: `liked_posts`, `story_likes`, `post_comments_*`, `reels_comments`.
- Pratinjau hasil sebelum disimpan: jumlah akun, duplikat yang dibuang, entri tidak valid, peringatan.
- Panduan langkah demi langkah mengambil data lewat Meta Accounts Center, dengan tombol yang membuka halaman resminya di tab baru. Login terjadi di Instagram; aplikasi tidak pernah meminta atau melihat kredensial.
- ZIP contoh sintetis yang bisa diunduh untuk mencoba alur impor.

**Kriteria terima:** fixture ZIP/JSON/HTML menghasilkan himpunan akun yang sama; file rusak, salah format, atau berbahaya ditolak tanpa merusak data yang sudah tersimpan.

### 7.3 Followers & Following
- Halaman Followers, Following, Not Following Back, dan Mutual Followers.
- Segmen "belum kamu follow balik" di halaman Followers.
- Pencarian username, filter (relasi, perlindungan, status cleanup), pengurutan (username, tanggal).
- Pilihan ganda dengan aksi massal: favorit, whitelist, tambah ke antrean cleanup, ekspor pilihan.
- Tombol buka profil Instagram di tab baru.

### 7.4 Cleanup Manager
- **Rekomendasi** akun yang layak dipertimbangkan untuk di-unfollow, lengkap dengan alasan yang transparan (bukan skor).
- Pilih satu/beberapa, pilih semua, batalkan semua.
- **Favorit** dan **whitelist** untuk melindungi akun penting dari rekomendasi.
- **Antrean review** dengan aksi: Buka Profil Instagram, Tandai Sudah Ditinjau, Tandai Sudah Di-unfollow (dengan dialog konfirmasi), Pertahankan.
- **Riwayat cleanup** dan **progres** (sudah diproses / total antrean).
- Verifikasi pasif: bila impor berikutnya menunjukkan akun sudah tidak ada di following, riwayat ditandai "terverifikasi".
- **Mode Unfollow Cepat** (`/cleanup/quick`) untuk menghabiskan antrean panjang:
  - Satu tombol memasukkan semua akun yang tidak follow back ke antrean — kecuali favorit, whitelist, daftar "Pertahankan", dan akun yang sudah ada di antrean atau riwayat.
  - Satu akun per layar: Buka Profil Instagram → pengguna unfollow sendiri di Instagram → **Sudah di-unfollow** → profil akun berikutnya dibuka otomatis di tab baru (bisa dimatikan).
  - Lewati, Pertahankan, dan Urungkan untuk tindakan terakhir; progres sesi; layar selesai.
  - Sebelum sesi dimulai, pengguna diberi tahu bahwa di mode ini tidak ada dialog konfirmasi per akun dan bahwa Instagram dapat membatasi akun yang unfollow terlalu cepat.

**Kriteria terima:** status "sudah di-unfollow" tidak pernah muncul tanpa konfirmasi eksplisit pengguna; akun terlindungi tidak pernah masuk rekomendasi. Di Mode Unfollow Cepat, konfirmasi eksplisit itu berupa satu tekanan tombol per akun yang baru aktif setelah profil akun tersebut dibuka; aplikasi tidak pernah menandai, apalagi meng-unfollow, dengan sendirinya.

### 7.5 Interaction Analyzer
- Akun yang sering kamu like dan sering kamu komentari.
- Akun yang jarang berinteraksi **menurut data yang tercatat**.
- Rentang riwayat interaksi yang tersedia.
- Filter periode 30 / 60 / 90 / 180 hari (dihitung mundur dari waktu impor).
- Bila data tidak ada: **"Data Tidak Tersedia"**.

**Batasan data:** ekspor Instagram hanya memuat interaksi *yang kamu lakukan* (like dan komentar yang kamu berikan). Ekspor tidak memuat siapa yang menyukai atau mengomentari postinganmu. Aplikasi menyatakan hal ini secara terbuka.

### 7.6 Feed Manager
- Akun yang direkomendasikan untuk ditinjau.
- Daftar **Pertahankan**, **Mute**, **Unfollow**, dan **Favorit**.
- Panduan mengatur rekomendasi beranda Instagram.
- Tautan ke profil Instagram untuk tindakan manual.
- Daftar Unfollow bisa dikirim ke antrean Cleanup Manager.

### 7.7 History
- Snapshot analisis tersimpan lokal setiap impor.
- Perbandingan dua snapshot: follower baru, follower hilang, following baru, following dilepas.
- Grafik pertumbuhan.
- Log aktivitas cleanup.
- Hapus snapshot tertentu atau seluruh riwayat.

### 7.8 Export
- CSV dan JSON untuk setiap daftar.
- Ekspor akun terpilih.
- Unduh hasil analisis lengkap.
- CSV dilindungi dari *CSV injection*.

### 7.9 Settings
- Bahasa (ID/EN).
- Penyimpanan lokal: pemakaian ruang, jumlah data, batas snapshot, penyimpanan persisten, cadangan data lokal.
- Hapus Semua Data dengan konfirmasi.
- Kebijakan Privasi, Disclaimer, Tentang EZUnfollow.

## 8. Persyaratan non-fungsional

| Area | Persyaratan |
|------|-------------|
| Privasi | Tidak ada permintaan jaringan selain memuat aset aplikasi; `connect-src 'none'` pada build produksi |
| Keamanan | Validasi setiap file; perlindungan XSS, HTML berbahaya, ZIP bomb, dan CSV injection |
| Performa | Lancar untuk puluhan ribu akun (daftar berpaginasi, perhitungan berbasis `Set`/`Map`) |
| Aksesibilitas | Kontras teks ≥ 4,5:1, navigasi keyboard, label ARIA, menghormati `prefers-reduced-motion` |
| Responsif | Desktop (≥ 1024 px), tablet (768–1023 px), mobile (< 768 px) |
| Bahasa | Seluruh teks antarmuka tersedia dalam ID dan EN |
| Kompatibilitas | Browser modern (Chrome, Edge, Safari, Firefox versi terbaru) |

## 9. Batasan kebijakan (wajib)

EZUnfollow **tidak boleh** memakai API privat, scraping tanpa izin, session cookie, password Instagram, atau cara apa pun untuk mengakali batasan Instagram. Unfollow, remove follower, dan mute selalu dilakukan pengguna sendiri di Instagram. Aplikasi menyatakan dengan jelas bahwa ia **tidak berafiliasi dengan Instagram maupun Meta**.

## 10. Asumsi dan risiko

| Risiko | Dampak | Mitigasi |
|--------|--------|----------|
| Meta mengubah struktur file ekspor | Impor gagal atau data tidak terbaca | Parser toleran terhadap beberapa varian; validasi eksplisit; pesan "format tidak dikenali" alih-alih data salah |
| Ekspor "semua data" berukuran sangat besar | Browser kehabisan memori | Batas ukuran ZIP; panduan memilih kategori "Followers and following" saja |
| Pengguna mengira data interaksi bersifat lengkap | Keputusan keliru | Label "menurut data yang tercatat" dan penjelasan batasan di halaman |
| Data browser terhapus | Riwayat hilang | Cadangan data lokal (JSON), opsi penyimpanan persisten |
| "Follower hilang" disalahartikan | Salah paham | Keterangan bahwa akun bisa juga nonaktif atau berganti username |

## 11. Definisi selesai

- Semua fitur di bagian 7 berjalan pada fixture ekspor sintetis (ZIP, JSON, HTML).
- Tes unit, integrasi, end-to-end, dan responsif lulus; build produksi berhasil.
- Dokumen `PRD.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `ROADMAP.md`, dan `README.md` tersedia.
- Kode berada di feature branch dengan Pull Request terbuka; **belum** di-merge ke `main` dan **belum** di-deploy ke produksi sampai disetujui.
