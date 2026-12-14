# Arsitektur — EZUnfollow

Dokumen ini menjelaskan bagaimana EZUnfollow dibangun: batas sistem, alur data, model penyimpanan, model keamanan, dan strategi pengujian.

---

## 1. Gambaran umum

EZUnfollow adalah **Single Page Application murni sisi klien**. Tidak ada backend, tidak ada database eksternal, tidak ada API pihak ketiga. Server (Vercel) hanya menyajikan file statis hasil build.

```
┌──────────────────────────── Browser pengguna ────────────────────────────┐
│                                                                          │
│  File ekspor Instagram          ┌───────────────┐                        │
│  (ZIP / JSON / HTML)  ────────► │  Import       │                        │
│                                 │  pipeline     │                        │
│                                 └──────┬────────┘                        │
│                                        │ akun + interaksi tervalidasi    │
│                                        ▼                                 │
│  ┌───────────┐   baca/tulis   ┌───────────────┐   turunan   ┌─────────┐  │
│  │ IndexedDB │ ◄────────────► │  App Store    │ ──────────► │ Analisis│  │
│  │ (lokal)   │                │  (React ctx)  │             │ (murni) │  │
│  └───────────┘                └──────┬────────┘             └────┬────┘  │
│                                      │                           │       │
│                                      ▼                           ▼       │
│                               ┌──────────────────────────────────────┐   │
│                               │  Halaman & komponen (React)          │   │
│                               └──────────────┬───────────────────────┘   │
│                                              │ unduhan (Blob)            │
│                                              ▼                           │
│                                      CSV / JSON di perangkat             │
└──────────────────────────────────────────────────────────────────────────┘
        ▲ hanya aset statis (HTML/JS/CSS/font)          │ tautan profil dibuka
        │                                               ▼ pengguna di tab baru
   Hosting statis (Vercel)                       instagram.com (manual)
```

Satu-satunya hubungan dengan Instagram adalah **tautan biasa** yang dibuka pengguna di tab baru: profil akun (`www.instagram.com/<username>/`) dan halaman Accounts Center resmi tempat pengguna meminta ekspornya sendiri (`accountscenter.instagram.com/info_and_permissions/`, konstanta di `src/lib/links.ts`). Login selalu terjadi di Instagram. Aplikasi tidak pernah memanggil Instagram. Di Mode Unfollow Cepat, profil akun berikutnya dibuka dengan `window.open(url, '_blank', 'noopener,noreferrer')` langsung dari klik pengguna — tetap navigasi biasa di tab terpisah, tanpa opener dan tanpa referrer; karena itu tab lama tidak bisa dipakai ulang.

## 2. Tumpukan teknologi

| Lapisan | Pilihan | Catatan |
|---------|---------|---------|
| UI | React 19 + TypeScript | Mode strict |
| Build | Vite 8 | Build statis ke `dist/` |
| Gaya | Tailwind CSS 4 | Token desain di `src/index.css` (`@theme`) |
| Ikon | Lucide (`lucide-react`) | |
| ZIP | JSZip | Dibungkus pembaca aman (`src/lib/zip.ts`) |
| Penyimpanan | IndexedDB | Pembungkus tipis tanpa pustaka tambahan (`src/lib/db.ts`) |
| Font | Inter Variable (di-hosting sendiri) | Tidak ada permintaan ke CDN font |
| Tes unit/integrasi | Vitest + Testing Library + jsdom + fake-indexeddb | |
| Tes end-to-end | Playwright | Dijalankan pada build produksi |
| Hosting | Vercel (statis) | Deploy hanya setelah disetujui |

Sengaja **tanpa** pustaka router, pustaka grafik, dan pustaka state: kebutuhan aplikasi cukup kecil untuk router ringan sendiri (`src/router.tsx`), grafik SVG sendiri (`src/components/LineChart.tsx`), dan React Context.

## 3. Struktur folder

```
EZUnfollow/
├── index.html
├── public/
│   ├── favicon.svg
│   └── sample/                  ZIP ekspor contoh (sintetis)
├── scripts/
│   └── build-fixtures.mjs       pembuat fixture sintetis
├── src/
│   ├── main.tsx                 titik masuk
│   ├── App.tsx                  peta rute → halaman
│   ├── router.tsx               router History API ringan
│   ├── index.css                Tailwind + token desain
│   ├── types.ts                 tipe domain
│   ├── lib/                     logika murni, tanpa React
│   │   ├── username.ts          normalisasi & validasi username
│   │   ├── limits.ts            batas keamanan impor
│   │   ├── detect.ts            deteksi jenis file
│   │   ├── dates.ts             format & parsing tanggal
│   │   ├── parse-json.ts        parser ekspor JSON
│   │   ├── parse-html.ts        parser ekspor HTML
│   │   ├── zip.ts               pembaca ZIP anti-ZIP-bomb
│   │   ├── importer.ts          orkestrasi impor
│   │   ├── analysis.ts          relasi, perbandingan, rekomendasi
│   │   ├── interactions.ts      agregasi interaksi per periode
│   │   ├── export.ts            CSV/JSON + unduhan
│   │   ├── quick.ts             Mode Unfollow Cepat: kandidat, urutan sesi, buka profil
│   │   ├── links.ts             alamat resmi Instagram yang ditautkan (Accounts Center)
│   │   ├── db.ts                IndexedDB
│   │   └── demo.ts              data contoh sintetis
│   ├── i18n/                    kamus ID/EN + provider
│   ├── store/                   App Store (state + aksi)
│   ├── components/              komponen UI bersama
│   └── pages/                   halaman (empat daftar akun berbagi satu file)
├── playwright.config.ts         e2e terhadap build produksi
└── tests/
    ├── fixtures/                ekspor sintetis (ZIP/JSON/HTML) + manifest
    ├── helpers/                 pembaca fixture, reset IndexedDB tiruan
    ├── unit/                    logika murni
    ├── integration/             store + komponen + IndexedDB tiruan
    └── e2e/                     Playwright (alur nyata + responsif)
```

Aturan ketergantungan: `pages → components → store → lib`. Folder `lib/` tidak mengimpor React sehingga bisa diuji sebagai fungsi murni.

## 4. Model data

### 4.1 Tipe inti

```ts
type AccountEntry = { username: string; timestamp: number | null }   // ms epoch

type Snapshot = {
  id: string
  createdAt: number
  source: 'import' | 'demo'
  files: string[]                 // nama file sumber
  followers: AccountEntry[]
  following: AccountEntry[]
  stats: { followers; following; mutual; notFollowingBack; notFollowedBack }
}

type InteractionEvent = { username: string; timestamp: number | null; kind: 'like' | 'comment' }

type InteractionData = {
  importedAt: number
  hasLikes: boolean               // file like ditemukan & terbaca
  hasComments: boolean            // file komentar ditemukan & terbaca
  events: InteractionEvent[]
  files: string[]
}

type AccountTag = {
  username: string
  favorite: boolean
  whitelist: boolean
  feed: 'keep' | 'mute' | 'unfollow' | null
  feedDoneAt: number | null       // konfirmasi pengguna (mis. sudah di-mute)
  updatedAt: number
}

type CleanupItem = {
  username: string
  status: 'queued' | 'reviewed' | 'unfollowed'
  addedAt: number
  reviewedAt: number | null
  unfollowedAt: number | null
}

type ActivityEntry = { id: string; at: number; type: ActivityType; username?: string; count?: number }
```

### 4.2 IndexedDB (`ezunfollow`, versi 1)

| Object store | Kunci | Isi |
|--------------|-------|-----|
| `snapshots` | `id` | Snapshot followers/following per impor |
| `tags` | `username` | Favorit, whitelist, daftar feed |
| `cleanup` | `username` | Antrean dan riwayat cleanup |
| `activity` | `id` | Log aktivitas |
| `kv` | `key` | `interactions`, `settings` |

Preferensi bahasa disimpan di `localStorage` (`ezunfollow.lang`) agar tersedia sebelum IndexedDB selesai dibuka. Tidak ada data Instagram di `localStorage`.

### 4.3 State aplikasi

`AppStore` memuat seluruh isi IndexedDB ke memori saat start, lalu setiap aksi **menulis ke IndexedDB terlebih dahulu** dan baru memperbarui state. Data turunan (relasi, perbandingan, rekomendasi) dihitung dengan `useMemo` dari snapshot terbaru — tidak disimpan — sehingga selalu konsisten.

## 5. Pipeline impor

```
File[] ──► validasi tipe & ukuran
       ──► ZIP? ── ya ──► baca aman (batas entri, ukuran, rasio) ──► file virtual
       ──► deteksi jenis (nama file + struktur)
       ──► parse (JSON / HTML) ──► normalisasi username ──► validasi
       ──► gabung + deduplikasi ──► ImportResult (pratinjau)
       ──► konfirmasi pengguna ──► simpan snapshot + interaksi
```

### 5.1 Deteksi jenis file

| Nama dasar file | Jenis |
|-----------------|-------|
| `followers*.json` / `.html` | followers |
| `following*.json` / `.html` (bukan `following_hashtags`) | following |
| `liked_posts*`, `story_likes*` | like |
| `post_comments*`, `reels_comments*` | komentar |
| `close_friends`, `blocked_profiles`, `pending_follow_requests`, dll. | dikenali, tidak dipakai |

Untuk JSON, struktur menjadi penentu kedua: kunci `relationships_following` → following; kunci `relationships_followers` → followers. File lepas yang tidak bisa ditentukan jenisnya ditolak dengan pesan yang jelas.

### 5.2 Varian format yang didukung

- **Relasi JSON:** array akar atau objek ber-kunci `relationships_*`; username diambil dari `string_list_data[].value`, lalu `href`, lalu `title` (varian ekspor terbaru).
- **Relasi HTML:** semua tautan profil `instagram.com/<username>` atau `instagram.com/_u/<username>`; tanggal diambil dari elemen di sebelahnya bila bisa diurai.
- **Like JSON:** `likes_media_likes[].title` (lama) atau `label_values` berlabel `Username` (baru); `story_activities_story_likes`.
- **Komentar JSON:** `string_map_data["Media Owner"].value` dan `string_map_data["Time"].timestamp`.
- **Interaksi HTML:** blok ber-judul username (like) dan tabel `Media Owner` / `Time` (komentar).

Bila sebuah file interaksi tidak mengikuti varian yang dikenal, ia dilaporkan sebagai tidak terbaca dan data tersebut tampil sebagai **Data Tidak Tersedia** — tidak ditebak.

### 5.3 Normalisasi username

`trim` → buang `@` di depan → ambil dari URL bila berupa tautan → huruf kecil → harus cocok `^[a-z0-9._]{1,30}$`. Yang tidak cocok ditolak dan dihitung sebagai "entri tidak valid". Karena pola ini sangat ketat, username tidak mungkin membawa HTML, skrip, atau formula spreadsheet.

## 6. Algoritma analisis

Dengan `F` = himpunan followers dan `G` = himpunan following:

| Daftar | Definisi |
|--------|----------|
| Mutual | `F ∩ G` |
| Tidak follow back | `G \ F` |
| Belum kamu follow balik | `F \ G` |
| Follower baru | `F_baru \ F_lama` |
| Unfollower (follower hilang) | `F_lama \ F_baru` |
| Following baru | `G_baru \ G_lama` |
| Following dilepas | `G_lama \ G_baru` |

Semua operasi memakai `Set`, kompleksitas linear terhadap jumlah akun.

**Rekomendasi cleanup** = (`G \ F`) ∪ (akun di daftar feed "Unfollow"), dikurangi akun favorit, whitelist, daftar feed "Pertahankan", dan akun yang sudah ada di antrean/riwayat. Setiap rekomendasi membawa **alasan** yang bisa diverifikasi (mis. "tidak follow back", "tidak ada interaksi tercatat dalam 90 hari") — bukan skor.

**Interaksi** dihitung sebagai jumlah kejadian per username dalam periode `[waktu impor − N hari, waktu impor]`. Kejadian tanpa tanggal hanya dihitung pada periode "Semua". "Tidak ada interaksi tercatat" tidak pernah disajikan sebagai "tidak pernah berinteraksi".

## 7. Model keamanan dan privasi

| Ancaman | Penanganan |
|---------|------------|
| Data pengguna terkirim keluar | Tidak ada kode jaringan; CSP produksi `connect-src 'none'`; tidak ada analitik, font, atau skrip pihak ketiga |
| XSS dari isi file | React meng-escape seluruh teks; tidak ada `dangerouslySetInnerHTML`; username divalidasi pola ketat; URL profil **dibentuk ulang** dari username tervalidasi, bukan diambil dari file |
| HTML berbahaya | HTML diurai dengan `DOMParser` (dokumen inert, skrip tidak dijalankan) dan hanya atribut/teks tautan yang dibaca; HTML impor tidak pernah disisipkan ke halaman |
| ZIP bomb | Batas ukuran arsip, jumlah entri, ukuran per entri, total ukuran terurai, dan rasio kompresi; ukuran nyata dihitung saat streaming sehingga header palsu tidak lolos; ZIP bersarang tidak dibuka |
| File raksasa / JSON bersarang dalam | Batas ukuran file; penelusuran rekursif dibatasi kedalamannya; kegagalan parse ditangkap per file |
| CSV injection | Sel yang diawali `=`, `+`, `-`, `@`, tab, atau CR diberi awalan `'`; semua sel dikutip |
| Clickjacking / MIME sniffing | Header `X-Frame-Options`, `frame-ancestors 'none'`, `X-Content-Type-Options` di `vercel.json` |
| Kebocoran referrer ke Instagram | `rel="noopener noreferrer"` dan `Referrer-Policy: no-referrer` |
| Data pribadi masuk repo | Hanya fixture sintetis; pola ekspor asli diabaikan `.gitignore` |

Kebijakan CSP (meta tag pada build produksi dan header di Vercel):

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self'; connect-src 'none';
object-src 'none'; base-uri 'self'; form-action 'none'
```

`'unsafe-inline'` pada `style-src` hanya untuk atribut gaya yang dihasilkan komponen (lebar progres, posisi tooltip). Skrip inline tetap dilarang.

Batas impor (lihat `src/lib/limits.ts`):

| Batas | Nilai |
|-------|-------|
| Ukuran ZIP | 512 MB |
| Jumlah entri ZIP | 100.000 |
| Entri relevan yang diurai | 500 |
| Ukuran terurai per entri | 64 MB |
| Total ukuran terurai | 256 MB |
| Rasio kompresi maksimum | 200× (untuk entri > 1 MB) |
| Ukuran file JSON/HTML lepas | 64 MB |
| Jumlah akun per daftar | 1.000.000 |

## 8. Routing

Router ringan berbasis History API (`pushState` + `popstate`) memetakan dua belas path statis ke halaman: sebelas halaman menu dan satu sub-halaman (`/cleanup/quick`), yang tetap menyalakan menu induknya. Vercel diberi aturan *rewrite* ke `index.html` agar tautan langsung tetap berfungsi.

| Path | Halaman |
|------|---------|
| `/` | Dashboard |
| `/import` | Import Data |
| `/followers` | Followers |
| `/following` | Following |
| `/not-following-back` | Not Following Back |
| `/mutual` | Mutual Followers |
| `/interactions` | Interaction Analyzer |
| `/cleanup` | Cleanup Manager |
| `/cleanup/quick` | Mode Unfollow Cepat |
| `/feed` | Feed Manager |
| `/history` | History |
| `/settings` | Settings |

## 9. Internasionalisasi

Kamus bertipe di `src/i18n/id.ts` (sumber kebenaran) dan `src/i18n/en.ts`. Tipe TypeScript memaksa kedua kamus memiliki kunci yang sama; tes unit memeriksa ulang. Angka dan tanggal diformat dengan `Intl` sesuai bahasa aktif.

## 10. Strategi pengujian

| Tingkat | Alat | Cakupan |
|---------|------|---------|
| Unit | Vitest | Normalisasi, parser JSON/HTML, ZIP aman, analisis, perbandingan, interaksi, ekspor CSV/JSON, kamus |
| Integrasi | Vitest + Testing Library + fake-indexeddb | Impor → store → IndexedDB, favorit/whitelist, alur cleanup, daftar (cari/filter/urut/pilih), hapus data |
| End-to-end | Playwright (Chromium; WebKit untuk impor dan responsif) pada build produksi | Impor ZIP/JSON/HTML, drag and drop, daftar, cleanup, Mode Unfollow Cepat (tab profil tanpa opener/referrer), feed, riwayat, ekspor, pengaturan, privasi jaringan (CSP), keyboard |
| Responsif | Playwright (viewport desktop/tablet/mobile) | Tidak ada overflow horizontal, navigasi berfungsi di tiap ukuran |
| Build | `tsc` + `vite build` | Build produksi tanpa galat |

Semua data uji **sintetis** dan dibuat oleh `scripts/build-fixtures.mjs`.

## 11. Build dan deploy

- `npm run build` → `dist/` (statis).
- `vercel.json` mengatur *rewrite* SPA dan header keamanan.
- **Deploy produksi hanya setelah Pull Request disetujui dan di-merge ke `main`.**

## 12. Keputusan arsitektur

| Keputusan | Alasan |
|-----------|--------|
| Tanpa backend | Privasi: data tidak pernah meninggalkan perangkat |
| Pratinjau sebelum simpan | Pengguna melihat apa yang terbaca sebelum data lama tergantikan |
| Snapshot utuh per impor | Perbandingan riwayat sederhana dan dapat diaudit |
| Snapshot identik tidak digandakan | Impor ulang tak sengaja tidak menghapus informasi "unfollower terbaru" |
| Paginasi, bukan virtual scroll | Sederhana, mudah diakses keyboard, tetap cepat untuk puluhan ribu baris |
| Alasan, bukan skor | Sesuai prinsip jujur terhadap data |
| Router & grafik buatan sendiri | Kebutuhan kecil; bundel lebih ringan; tanpa ketergantungan tambahan |
