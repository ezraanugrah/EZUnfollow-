# Design System — EZUnfollow

Bahasa visual EZUnfollow: **merah dan putih**, modern, minimalis, profesional. Hanya light mode.

Token didefinisikan satu kali di `src/index.css` (blok `@theme` Tailwind CSS 4) dan dipakai lewat kelas utilitas, misalnya `bg-primary`, `text-ink`, `border-line`.

---

## 1. Prinsip

1. **Merah untuk makna, putih untuk ruang.** Merah dipakai pada aksi utama, angka penting, dan status aktif. Sisanya putih dan netral.
2. **Tenang dan terbaca.** Hierarki dibangun dengan ukuran, ketebalan, dan jarak — bukan dengan banyak warna.
3. **Jujur.** Keadaan kosong, memuat, dan "Data Tidak Tersedia" dirancang sama seriusnya dengan keadaan berisi.
4. **Tanpa warna status tambahan.** Tidak ada hijau, kuning, atau biru. Makna naik/turun disampaikan dengan ikon, tanda `+`/`−`, dan teks.

## 2. Warna

### 2.1 Merek

| Token | Nilai | Pemakaian |
|-------|-------|-----------|
| `primary` | `#DC2626` | Tombol utama, tautan, angka sorotan, item navigasi aktif |
| `primary-dark` (Secondary) | `#B91C1C` | Hover/pressed, teks merah di atas latar lembut |
| `surface` (Background) | `#FFFFFF` | Kartu, sidebar, modal |
| `soft` (Soft Background) | `#FFF7F7` | Latar halaman, baris hover |
| `accent` | `#FEE2E2` | Latar badge, sorotan, ikon berlatar |

### 2.2 Netral (teks dan garis)

| Token | Nilai | Pemakaian |
|-------|-------|-----------|
| `ink` | `#1C1917` | Judul, angka utama |
| `body` | `#44403C` | Teks isi |
| `muted` | `#6B6460` | Teks sekunder, label, keterangan |
| `line` | `#F3E3E3` | Garis kartu dan pemisah |
| `line-strong` | `#E5CFCF` | Garis input, garis yang perlu terlihat |
| `accent-ink` | `#991B1B` | Teks di atas `accent` |

### 2.3 Kontras (WCAG 2.1)

| Teks | Latar | Rasio | Lulus |
|------|-------|-------|-------|
| `#FFFFFF` | `primary #DC2626` | 4,83 : 1 | AA |
| `#FFFFFF` | `primary-dark #B91C1C` | 6,47 : 1 | AA |
| `primary #DC2626` | `#FFFFFF` | 4,83 : 1 | AA |
| `primary #DC2626` | `soft #FFF7F7` | 4,58 : 1 | AA |
| `primary-dark #B91C1C` | `accent #FEE2E2` | 5,30 : 1 | AA |
| `accent-ink #991B1B` | `accent #FEE2E2` | 6,80 : 1 | AA |
| `ink #1C1917` | `#FFFFFF` | 17,49 : 1 | AAA |
| `body #44403C` | `#FFFFFF` | 10,27 : 1 | AAA |
| `body #44403C` | `soft #FFF7F7` | 9,73 : 1 | AAA |
| `muted #6B6460` | `#FFFFFF` | 5,81 : 1 | AA |
| `muted #6B6460` | `soft #FFF7F7` | 5,50 : 1 | AA |
| `muted #6B6460` | `accent #FEE2E2` | 4,75 : 1 | AA |

Aturan: `primary` **tidak** dipakai sebagai teks kecil di atas `accent` (3,95 : 1) — gunakan `accent-ink` atau `primary-dark`.

## 3. Tipografi

- **Font:** Inter Variable, di-hosting sendiri (tanpa CDN), cadangan `system-ui`.
- **Angka:** `tabular-nums` pada statistik dan tabel agar kolom rata.

| Gaya | Ukuran / tinggi baris | Ketebalan | Pemakaian |
|------|----------------------|-----------|-----------|
| Display | 30 / 36 px | 700 | Angka kartu statistik |
| H1 | 24 / 32 px | 700 | Judul halaman |
| H2 | 18 / 28 px | 600 | Judul kartu/bagian |
| H3 | 15 / 22 px | 600 | Sub-judul |
| Body | 14 / 22 px | 400 | Teks isi |
| Small | 13 / 20 px | 400–500 | Keterangan, label |
| Caption | 12 / 16 px | 500 | Badge, label kecil |

## 4. Jarak, radius, bayangan

- **Grid jarak:** kelipatan 4 px (4, 8, 12, 16, 20, 24, 32, 40, 48).
- **Radius:** 8 px (input, tombol), 12 px (kartu kecil, badge besar), 16 px (kartu, modal), penuh (pil, avatar).
- **Bayangan:** `card` = `0 1px 2px rgba(28,25,23,.04), 0 1px 3px rgba(28,25,23,.06)`; `pop` = `0 12px 32px rgba(127,29,29,.14)` untuk modal, menu, toast.
- **Garis:** 1 px `line`; kartu selalu bergaris tipis agar terbaca di atas latar `soft`.

## 5. Tata letak dan responsif

| Breakpoint | Lebar | Perilaku |
|------------|-------|----------|
| Mobile | < 768 px | Top bar + menu laci; kartu statistik 2 kolom; daftar berbentuk kartu ringkas; aksi massal menempel di bawah |
| Tablet | 768–1023 px | Top bar + menu laci; kartu statistik 3–4 kolom; tabel penuh |
| Desktop | ≥ 1024 px | Sidebar tetap 256 px; konten maksimum 1200 px |

- Area sentuh minimum 40 × 40 px.
- Tidak boleh ada scroll horizontal pada tingkat halaman.

## 6. Komponen

| Komponen | Varian / keadaan |
|----------|------------------|
| **Button** | `primary` (merah, teks putih), `secondary` (putih, garis, teks merah), `ghost` (transparan, teks netral), `danger` (sama dengan primary, khusus aksi merusak, selalu disertai konfirmasi); ukuran `sm`/`md`; keadaan hover, fokus, nonaktif, memuat |
| **IconButton** | Persegi 36–40 px dengan `aria-label`; keadaan aktif (mis. favorit terisi) |
| **Card** | Latar putih, garis `line`, radius 16 px, padding 20–24 px |
| **StatCard** | Ikon berlatar `accent`, label, angka display, keterangan; varian `highlight` untuk angka yang perlu ditindak |
| **Badge** | `accent` (latar accent, teks accent-ink), `outline` (garis, teks muted), `solid` (merah, teks putih) |
| **Input / Select / Search** | Tinggi 40 px, garis `line-strong`, fokus cincin merah |
| **Checkbox** | Kotak 18 px, tercentang merah; keadaan *indeterminate* untuk pilih sebagian |
| **Tabs / Segmented** | Pil; aktif = latar `accent`, teks `accent-ink` |
| **AccountList** | Baris: kotak centang, avatar inisial, `@username`, tanggal, badge relasi, aksi (favorit, whitelist, buka profil) |
| **BulkBar** | Muncul saat ada pilihan; jumlah terpilih + aksi massal |
| **Pagination** | Sebelumnya/berikutnya, posisi halaman, ukuran halaman |
| **Modal / ConfirmDialog** | Tirai gelap lembut, kartu putih, fokus terperangkap, `Esc` menutup |
| **Toast** | Pojok bawah; menghilang otomatis; `role="status"` |
| **DropZone** | Garis putus-putus; keadaan diam, seret-di-atas, memproses |
| **ProgressBar** | Trek `accent`, isi `primary` |
| **EmptyState** | Ikon berlatar accent, judul, penjelasan, satu aksi utama |
| **DataUnavailable** | Varian EmptyState untuk data yang memang tidak ada di ekspor |
| **Skeleton** | Blok `accent` berdenyut lembut saat memuat |
| **LineChart** | SVG; lihat bagian 8 |

Avatar akun adalah **inisial** di atas latar `accent`. Aplikasi tidak pernah memuat foto profil dari Instagram.

## 7. Ikon dan logo

- **Ikon:** Lucide, goresan 2 px (1,75 px pada ukuran kecil), ukuran 16/18/20 px.
- **Logo:** konsep *user-minus* — siluet pengguna dengan tanda minus, warna putih di atas kotak merah `primary` ber-radius. Wordmark "EZ" tebal berwarna `ink` diikuti "Unfollow" berwarna `primary`.
- **Favicon:** tanda logo yang sama dalam SVG (`public/favicon.svg`).

## 8. Grafik

- Dua seri: **Followers** (garis utuh `primary`, titik bulat) dan **Following** (garis putus-putus `ink`, titik persegi). Perbedaan tidak hanya mengandalkan warna.
- Garis bantu horizontal tipis `line`; label sumbu `muted` 12 px.
- Tooltip saat hover/fokus menampilkan tanggal dan kedua nilai.
- Satu snapshot → titik tunggal dengan keterangan "impor lagi nanti untuk melihat perubahan".
- Tabel data tersedia sebagai alternatif yang mudah diakses.

## 9. Gerak

- Durasi 150–220 ms, easing `cubic-bezier(.2,.8,.2,1)`.
- Dipakai untuk: transisi halaman (fade + geser 4 px), modal, laci navigasi, toast, isi progres.
- `prefers-reduced-motion: reduce` mematikan seluruh animasi.

## 10. Aksesibilitas

- Seluruh aksi dapat dijalankan dengan keyboard; cincin fokus merah 2 px selalu terlihat.
- Landmark semantik (`header`, `nav`, `main`), satu `h1` per halaman.
- Tombol ikon memiliki `aria-label`; status penting diumumkan lewat `role="status"`.
- Informasi tidak disampaikan hanya dengan warna.

## 11. Suara dan bahasa

- **Indonesia:** santai tapi rapi, memakai "kamu". Contoh: "Belum ada data. Impor file ekspor Instagram-mu untuk mulai."
- **English:** clear and friendly. Example: "No data yet. Import your Instagram export to get started."
- Istilah yang sudah lazim tetap dipakai apa adanya: *followers*, *following*, *follow back*, *unfollow*, *mute*.
- Tombol memakai kata kerja: "Impor data", "Tandai sudah ditinjau", "Buka profil".
- Tidak menjanjikan hal yang tidak dilakukan aplikasi. Selalu jelas bahwa tindakan di Instagram dilakukan pengguna sendiri.
