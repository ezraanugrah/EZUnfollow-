# EZUnfollow

**Smart Social Cleanup** — rapikan koneksi Instagram-mu memakai file ekspor resmi, sepenuhnya di browser.

Tanpa login Instagram. Tanpa password. Tanpa server. Data tidak pernah meninggalkan perangkatmu.

> EZUnfollow tidak berafiliasi dengan, tidak disponsori, dan tidak didukung oleh Instagram maupun Meta.

---

## Apa yang dilakukan

| Halaman | Fungsi |
|---------|--------|
| **Dashboard** | Ringkasan followers, following, saling follow, tidak follow back, perubahan sejak impor sebelumnya, grafik, progres cleanup |
| **Import Data** | Seret file ZIP/JSON/HTML dari "Download your information"; pratinjau dulu, baru simpan |
| **Followers · Following · Not Following Back · Mutual Followers** | Cari, filter, urutkan, pilih banyak, favorit, whitelist, ekspor CSV/JSON |
| **Cleanup Manager** | Rekomendasi beralasan → antrean review → buka profil → tandai setelah kamu unfollow sendiri → diverifikasi oleh impor berikutnya |
| **Mode Unfollow Cepat** | Satu tombol memasukkan semua yang tidak follow back ke antrean, lalu memandu satu akun per layar: profil dibuka untukmu, kamu unfollow di Instagram, tandai, dan profil berikutnya langsung terbuka |
| **Interaction Analyzer** | Akun yang paling sering dan paling jarang kamu like/komentari, per periode — atau "Data Tidak Tersedia" bila ekspor tidak memuatnya |
| **Feed Manager** | Daftar Pertahankan / Mute / Unfollow / Favorit plus panduan merapikan beranda |
| **History** | Snapshot setiap impor, perbandingan dua snapshot, grafik pertumbuhan, log aktivitas |
| **Settings** | Bahasa (Indonesia/English), penyimpanan, cadangan, hapus semua data, privasi, disclaimer |

## Apa yang sengaja **tidak** dilakukan

- **Tidak meminta login, password, OTP, atau cookie sesi Instagram.**
- **Tidak melakukan unfollow, mute, atau remove follower secara otomatis.** Aplikasi menyiapkan daftar dan membuka profil; tombol Unfollow kamu ketuk sendiri di Instagram.
- Tidak memakai API privat atau scraping.
- Tidak punya backend, analitik, iklan, atau pelacak.

Alasannya sederhana: Instagram tidak menyediakan API resmi untuk mengambil daftar followers akun pribadi maupun untuk unfollow. Aplikasi yang tetap melakukannya harus memegang password atau sesi akunmu dan melanggar ketentuan Instagram — akun berisiko dibatasi atau dinonaktifkan. EZUnfollow memilih jalur resmi: file ekspor yang kamu minta sendiri.

## Cara mengambil data dari Instagram

Halaman Import Data punya tombol **Buka Accounts Center Instagram** yang langsung membuka halaman resmi Instagram untuk meminta data. Login terjadi di Instagram, bukan di EZUnfollow.

1. Tekan tombol itu (atau di aplikasi Instagram: profil → menu ☰ → **Accounts Center** → **Your information and permissions**).
2. **Export your information** → **Create export** (di versi lama: *Download your information*).
3. Pilih akunmu → **Next** → **Export to device**.
4. Pada pilihan informasi, cukup centang **Followers and following**. Opsional: **Likes** dan **Comments** untuk Interaction Analyzer.
5. Rentang **All time** · format **JSON** (disarankan) atau HTML → **Start export**.
6. Setelah Instagram memberi tahu file siap, unduh ZIP-nya dari **Available downloads** dan seret ke halaman Import Data. Tidak perlu diekstrak.

Nama menu mengikuti [Pusat Bantuan Instagram](https://help.instagram.com/181231772500920) dan bisa sedikit berbeda antar versi. Waktu tunggu ditentukan Instagram (menurut mereka bisa sampai 30 hari), dan file yang sudah siap hanya tersedia empat hari.

Belum punya file? Halaman Import Data menyediakan ZIP contoh sintetis dan tombol "Coba dengan data contoh".

## Membersihkan yang tidak follow back

1. Impor ZIP-nya, lalu buka **Not Following Back** → **Mode Unfollow Cepat**.
2. Tekan **Masukkan semua akun & mulai**. Favorit, whitelist, dan daftar "Pertahankan" tidak ikut.
3. Untuk tiap akun: **Buka Profil Instagram** → ketuk Following → Unfollow di Instagram → kembali ke EZUnfollow → **Sudah di-unfollow**. Profil akun berikutnya langsung terbuka.
4. Ragu? **Lewati** atau **Pertahankan**. Salah tekan? **Urungkan**.
5. Minta ekspor baru beberapa waktu kemudian dan impor lagi: riwayat cleanup menandai mana yang sudah terverifikasi hilang dari following.

Setiap profil dibuka di tab baru yang terisolasi (`noopener noreferrer`), jadi Instagram tidak tahu kamu datang dari EZUnfollow dan tidak bisa menyentuh tab aplikasi. Instagram dapat membatasi sementara akun yang unfollow terlalu banyak dalam waktu singkat dan tidak mengumumkan batasnya — kerjakan bertahap.

## Privasi dan keamanan

- Semua file dibaca dan diurai di browser; hasilnya disimpan di IndexedDB perangkat ini.
- Build produksi memasang Content Security Policy `connect-src 'none'`: `fetch`, XHR, beacon, dan WebSocket diblokir oleh browser, sehingga aplikasi **tidak bisa** mengirim data ke mana pun.
- Font di-hosting sendiri; foto profil tidak pernah dimuat. Tautan keluar hanya menuju Instagram sendiri — profil akun dan halaman Accounts Center resmi — dan selalu dibuka di tab baru dengan `noopener noreferrer`, tanpa parameter apa pun.
- Impor dijaga batas ukuran dan pemeriksaan ZIP bomb; isi file tidak pernah dirender sebagai HTML.
- Ekspor CSV menetralkan sel yang bisa ditafsirkan sebagai formula.
- "Hapus Semua Data" di Settings mengosongkan seluruh penyimpanan lokal.

Rinciannya ada di [ARCHITECTURE.md](ARCHITECTURE.md) bagian 7.

## Memulai

Butuh Node.js 22 atau lebih baru.

```bash
npm install
```

```bash
npm run dev
```

Buka alamat yang dicetak Vite (bawaan `http://localhost:5173`).

### Skrip

| Perintah | Fungsi |
|----------|--------|
| `npm run dev` | Server pengembangan |
| `npm run build` | Typecheck lalu build produksi ke `dist/` |
| `npm run preview` | Menyajikan hasil build secara lokal |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc -b` |
| `npm run test` | Tes unit dan integrasi (Vitest) |
| `npm run test:e2e` | Tes end-to-end (Playwright) terhadap build produksi |
| `npm run fixtures` | Membangkitkan ulang fixture sintetis |
| `npm run check` | Lint + typecheck + tes + build + e2e |

## Pengujian

| Tingkat | Lokasi | Cakupan |
|---------|--------|---------|
| Unit | `tests/unit/` | Username, tanggal, deteksi file, parser JSON/HTML, ZIP aman, importer, analisis, interaksi, ekspor, data contoh, IndexedDB, paritas kamus |
| Integrasi | `tests/integration/` | App Store + IndexedDB tiruan, dan aplikasi utuh di jsdom: impor, daftar, cleanup, riwayat, pengaturan |
| End-to-end | `tests/e2e/` | Impor ZIP/JSON/HTML dan seret-lepas, daftar dan ekspor, cleanup sampai verifikasi, Mode Unfollow Cepat, Feed Manager, History, Settings, privasi jaringan, keyboard, responsif desktop/tablet/mobile |

Tes e2e membutuhkan browser Playwright:

```bash
npx playwright install chromium webkit
```

```bash
npm run test:e2e
```

Tanpa mengunduh browser Playwright, pakai Google Chrome yang sudah terpasang (proyek WebKit dilewati):

```bash
E2E_CHANNEL=chrome npm run test:e2e
```

Semua data uji **sintetis** (username berawalan `ezfx_` dan `ezdemo_`), dibuat oleh `scripts/build-fixtures.mjs`. `tests/fixtures/manifest.json` adalah kunci jawabannya. **Data ekspor Instagram asli tidak boleh masuk repositori** — `.gitignore` sudah menolak pola nama yang umum.

## Teknologi

React 19 · TypeScript (strict) · Vite 8 · Tailwind CSS 4 · Lucide · JSZip · IndexedDB · Vitest · Testing Library · Playwright.

Sengaja tanpa pustaka router, grafik, maupun state: router History API, grafik SVG, dan store React Context ditulis sendiri agar bundel kecil dan tanpa ketergantungan pihak ketiga yang tidak perlu.

## Struktur

```
src/
├── lib/          logika murni tanpa React: parser, ZIP aman, analisis, ekspor, IndexedDB
├── store/        App Store (state + aksi) dan selector
├── i18n/         kamus Indonesia/English + provider
├── components/   kerangka aplikasi, daftar akun, grafik, komponen UI
└── pages/        halaman
tests/
├── fixtures/     ekspor sintetis + manifest
├── helpers/      pembaca fixture dan reset IndexedDB tiruan
├── unit/  integration/  e2e/
```

Aturan ketergantungan: `pages → components → store → lib`.

## Tampilan

Tema **hitam, putih, dan neon**: kerangka hitam, konten putih, aksen neon lime (`#C6FF00`) dengan cyan dan pink sebagai pendukung. Neon tidak pernah dipakai sebagai teks di atas putih; semua kombinasi warna memenuhi WCAG AA. Lihat [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

## Deploy

Aplikasi adalah situs statis. `vercel.json` mengatur *rewrite* SPA dan header keamanan (termasuk CSP yang sama dengan meta di build).

Alur rilis: kerjakan di branch fitur → Pull Request → tinjauan pemilik proyek → merge ke `main` → deploy produksi. **Tidak ada deploy produksi sebelum Pull Request disetujui.**

## Dokumen

- [PRD.md](PRD.md) — kebutuhan produk dan batasan kebijakan
- [ARCHITECTURE.md](ARCHITECTURE.md) — arsitektur, model data, keamanan, pengujian
- [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) — warna, tipografi, komponen
- [ROADMAP.md](ROADMAP.md) — status pekerjaan dan gagasan berikutnya

## Batasan yang perlu diketahui

- Hasil hanya seakurat file ekspor terakhir. Untuk melihat perubahan, minta ekspor baru dan impor lagi.
- "Follower hilang" bisa berarti unfollow, akun dinonaktifkan, atau ganti username.
- Data interaksi hanya memuat like dan komentar yang **kamu** berikan. Tidak tercatat bukan berarti tidak pernah terjadi.
- Data tersimpan per browser per perangkat. Gunakan "Unduh cadangan" di Settings sebelum membersihkan data browser.
