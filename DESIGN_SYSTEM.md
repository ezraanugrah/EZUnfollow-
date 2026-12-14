# Design System — EZUnfollow

Bahasa visual EZUnfollow: **hitam, putih, dan neon**. Hitam untuk kerangka, putih untuk isi, neon untuk hal yang perlu dilihat lebih dulu. Modern, tegas, tetap tenang dibaca. Satu tema saja (tanpa mode gelap/terang terpisah) — hitam dan putih sudah hadir berdampingan di setiap halaman.

Token didefinisikan satu kali di `src/index.css` (blok `@theme` Tailwind CSS 4) dan dipakai lewat kelas utilitas, misalnya `bg-neon`, `text-ink`, `border-line`.

---

## 1. Prinsip

1. **Hitam membingkai, putih memuat, neon menunjuk.** Sidebar, top bar, grafik, dan kartu sorotan berwarna hitam. Konten berada di kartu putih. Neon hanya untuk aksi utama, angka penting, dan status aktif.
2. **Aturan emas neon.** Neon **tidak pernah** menjadi teks di atas putih (kontras 1,19 : 1). Neon selalu berupa *isian* dengan teks dan garis hitam, atau berupa *teks/garis di atas hitam*.
3. **Satu neon utama, dua pendukung.** Lime adalah suara utama. Cyan dan pink hanya muncul untuk membedakan (seri kedua pada grafik, status "sudah ditinjau", peringatan/aksi merusak).
4. **Tenang dan terbaca.** Hierarki dibangun dengan ukuran, ketebalan, dan jarak. Neon yang dipakai di mana-mana berhenti berarti.
5. **Jujur.** Keadaan kosong, memuat, dan "Data Tidak Tersedia" dirancang sama seriusnya dengan keadaan berisi.

## 2. Warna

### 2.1 Hitam dan putih

| Token | Nilai | Pemakaian |
|-------|-------|-----------|
| `ink` | `#0A0A0A` | Sidebar, top bar, kartu sorotan, judul, angka utama, garis tombol |
| `coal` | `#171717` | Permukaan di atas hitam (hover menu, kotak info di sidebar) |
| `coal-line` | `#2E2E2E` | Garis dan trek di atas hitam |
| `ash` | `#A3A3A3` | Teks sekunder di atas hitam |
| `body` | `#262626` | Teks isi |
| `muted` | `#5C5C5C` | Teks sekunder, label, keterangan |
| `surface` | `#FFFFFF` | Kartu, input, modal |
| `soft` | `#F4F4F2` | Latar halaman, baris hover, ubin ringkasan |
| `line` | `#E5E5E1` | Garis kartu dan pemisah |
| `line-strong` | `#878782` | Garis input dan kotak centang (≥ 3 : 1) |

### 2.2 Neon

| Token | Nilai | Pemakaian |
|-------|-------|-----------|
| `neon` | `#C6FF00` | Tombol utama, menu aktif, angka sorotan di atas hitam, seri *Followers* pada grafik |
| `neon-soft` | `#F1FFC4` | Baris terpilih, catatan privasi, area lepas file saat diseret |
| `cyan` | `#00E5FF` | Seri *Following* pada grafik, badge "Sudah ditinjau" |
| `pink` | `#FF3D8B` | Aksi merusak (hapus data), peringatan "masih di-follow" |
| `pink-soft` | `#FFE3EE` | Latar catatan peringatan |

### 2.3 Kontras (WCAG 2.1)

| Teks | Latar | Rasio | Lulus |
|------|-------|-------|-------|
| `ink #0A0A0A` | `neon #C6FF00` | 16,69 : 1 | AAA |
| `neon #C6FF00` | `ink #0A0A0A` | 16,69 : 1 | AAA |
| `neon #C6FF00` | `coal #171717` | 15,12 : 1 | AAA |
| `ink #0A0A0A` | `neon-soft #F1FFC4` | 18,71 : 1 | AAA |
| `ink #0A0A0A` | `cyan #00E5FF` | 12,87 : 1 | AAA |
| `cyan #00E5FF` | `ink #0A0A0A` | 12,87 : 1 | AAA |
| `ink #0A0A0A` | `pink #FF3D8B` | 5,93 : 1 | AA |
| `pink #FF3D8B` | `ink #0A0A0A` | 5,93 : 1 | AA |
| `ink #0A0A0A` | `pink-soft #FFE3EE` | 16,47 : 1 | AAA |
| `#FFFFFF` | `ink #0A0A0A` | 19,80 : 1 | AAA |
| `ash #A3A3A3` | `ink #0A0A0A` | 7,85 : 1 | AAA |
| `ash #A3A3A3` | `coal #171717` | 7,11 : 1 | AAA |
| `ink #0A0A0A` | `#FFFFFF` | 19,80 : 1 | AAA |
| `body #262626` | `#FFFFFF` | 15,13 : 1 | AAA |
| `body #262626` | `soft #F4F4F2` | 13,74 : 1 | AAA |
| `muted #5C5C5C` | `#FFFFFF` | 6,69 : 1 | AA |
| `muted #5C5C5C` | `soft #F4F4F2` | 6,07 : 1 | AA |
| `muted #5C5C5C` | `neon-soft #F1FFC4` | 6,32 : 1 | AA |
| `line-strong #878782` (garis) | `#FFFFFF` / `soft` | 3,61 / 3,28 : 1 | AA (komponen UI) |

**Kombinasi terlarang:** `neon` di atas putih (1,19 : 1), `cyan` di atas putih (1,54 : 1), `pink` sebagai teks di atas putih (3,34 : 1). Ketiganya hanya boleh menjadi isian bergaris hitam atau tampil di atas hitam.

## 3. Tipografi

- **Font:** Inter Variable, di-hosting sendiri (tanpa CDN), cadangan `system-ui`.
- **Angka:** `tabular-nums` (utilitas `tabular`) pada statistik dan tabel agar kolom rata.

| Gaya | Ukuran / tinggi baris | Ketebalan | Pemakaian |
|------|----------------------|-----------|-----------|
| Display | 30 / 36 px | 700 | Angka kartu statistik |
| H1 | 24 / 32 px | 700 | Judul halaman |
| H2 | 18 / 28 px | 600 | Judul kartu/bagian |
| H3 | 15 / 22 px | 600 | Sub-judul |
| Body | 14 / 22 px | 400 | Teks isi |
| Small | 13 / 20 px | 400–500 | Keterangan, label |
| Caption | 12 / 16 px | 500–600 | Badge, label kecil, judul grup menu (huruf besar, berjarak) |

## 4. Jarak, radius, bayangan

- **Grid jarak:** kelipatan 4 px (4, 8, 12, 16, 20, 24, 32, 40, 48).
- **Radius:** 8 px (input, tombol), 12 px (ubin, kotak info), 16 px (kartu, modal, area lepas file), penuh (pil, badge, avatar).
- **Bayangan:** `card` = `0 1px 2px rgb(10 10 10 / .05), 0 1px 3px rgb(10 10 10 / .06)`; `pop` = `0 18px 44px rgb(10 10 10 / .22)` untuk modal, batang aksi massal, toast.
- **Pendar (`glow`):** `0 0 0 1px rgb(198 255 0 / .5), 0 0 22px rgb(198 255 0 / .45)` — hanya untuk logo dan hover kartu sorotan. Pendar adalah bumbu, bukan gaya umum.
- **Garis:** kartu putih selalu bergaris tipis `line` agar terbaca di atas latar `soft`. Elemen berisi neon selalu bergaris `ink`.

## 5. Tata letak dan responsif

| Breakpoint | Lebar | Perilaku |
|------------|-------|----------|
| Mobile | < 768 px | Top bar hitam + menu laci; kartu statistik 2 kolom; baris akun membungkus (ikon sebaris username, tombol aksi di bawahnya); aksi massal menempel di bawah |
| Tablet | 768–1023 px | Top bar hitam + menu laci; kartu statistik 4 kolom; filter daftar 3 kolom di bawah kolom cari |
| Desktop | ≥ 1024 px | Sidebar hitam tetap 256 px; konten maksimum 1200 px |

- Area sentuh minimum 40 × 40 px (36 px pada menu sidebar desktop, yang dioperasikan dengan penunjuk).
- Tidak boleh ada gulir horizontal pada tingkat halaman; tabel lebar bergulir di dalam kartunya sendiri.
- Sidebar muat tanpa bergulir pada tinggi layar 768 px; bila lebih pendek, daftar menu bergulir dan menu aktif selalu dibawa ke area terlihat.

## 6. Komponen

| Komponen | Varian / keadaan |
|----------|------------------|
| **Button** | `primary` (isi neon, teks dan garis hitam; hover bertukar menjadi hitam dengan teks neon), `secondary` (putih bergaris hitam; hover hitam), `ghost` (transparan; hover abu), `danger` (isi pink bergaris hitam, selalu disertai dialog konfirmasi), `dark` (hitam, teks neon); ukuran `sm`/`md`; keadaan hover, fokus, nonaktif (opasitas 45%), memuat |
| **IconButton** | Persegi 36–40 px dengan `aria-label`; keadaan aktif (`aria-pressed`, ikon terisi, mis. favorit) |
| **Card** | `light`: putih, garis `line`, radius 16 px, padding 20–24 px. `dark`: hitam, teks `ash`, judul putih — untuk grafik dan "Tentang" |
| **StatCard** | Label, angka display, keterangan, ikon neon di atas kotak hitam. Varian `highlight`: kartu hitam dengan angka neon untuk angka yang perlu ditindak ("Tidak follow back") |
| **Badge** | `neon` (isi neon), `dark` (hitam, teks neon), `cyan`, `pink` (isi bergaris hitam), `soft` (abu lembut), `outline` (garis, teks `muted`) |
| **Avatar** | Inisial neon di atas lingkaran hitam; ukuran `sm`/`md`/`lg` (besar untuk akun di Mode Unfollow Cepat) |
| **Input / Select / Search** | Tinggi 40 px, garis `line-strong`, latar putih |
| **Checkbox** (`.ez-check`) | Kotak 18 px; tercentang = hitam dengan centang neon; *indeterminate* = hitam dengan garis neon |
| **Tabs / Segmented** | Wadah pil putih; pilihan aktif = hitam dengan teks neon; jumlah ditampilkan di samping label |
| **AccountList** | Baris: kotak centang, avatar inisial, `@username`, tanggal, badge relasi dan status, aksi (favorit, whitelist, buka profil). Baris terpilih berlatar `neon-soft` |
| **BulkBar** | Batang hitam melayang di bawah; jumlah terpilih berwarna neon; aksi utama berisi neon |
| **Pagination** | Sebelumnya/berikutnya, posisi halaman, ukuran halaman |
| **Modal / ConfirmDialog** | Tirai hitam 70%, kartu putih, fokus terperangkap, `Esc` menutup, fokus kembali ke pemicu |
| **Toast** | Hitam dengan titik neon berpendar, pojok bawah; menghilang otomatis; `role="status"` |
| **DropZone** | Garis putus-putus `line-strong`; saat file diseret di atasnya: garis hitam dan latar `neon-soft` |
| **ProgressBar** | Trek `line` dengan isi neon bergaris hitam; di atas hitam: trek `coal-line`, isi neon polos. Nol persen tampil sebagai trek kosong |
| **Note** | Kotak keterangan: `soft` (netral), `neon` (privasi/batasan data), `pink` (peringatan) |
| **EmptyState** | Ikon neon di atas kotak hitam, judul, penjelasan, satu aksi utama; varian bergaris putus-putus untuk "memang tidak ada hasil" |
| **DataUnavailable** | Varian EmptyState untuk data yang memang tidak ada di ekspor — tidak pernah diganti angka nol |
| **Skeleton** | Blok abu berdenyut lembut saat memuat |
| **Kartu sesi cepat** | Satu akun per layar: avatar besar, `@username` utuh (tidak dipotong), dua langkah berdampingan — tautan *Buka Profil Instagram* dan tombol *Sudah di-unfollow*. Langkah yang sedang gilirannya memakai isian neon, yang lain putih bergaris; *Sudah di-unfollow* nonaktif sampai profil dibuka. Di bawahnya: Lewati, Pertahankan, Urungkan. Setiap berganti akun, fokus pindah ke namanya |
| **LineChart** | SVG di atas kartu hitam; lihat bagian 8 |

Avatar akun adalah **inisial**. Aplikasi tidak pernah memuat foto profil dari Instagram.

## 7. Ikon dan logo

- **Ikon:** Lucide, goresan 2 px, ukuran 15–18 px di dalam tombol dan 24–28 px pada keadaan kosong.
- **Logo:** konsep *user-minus* — siluet pengguna dengan tanda minus, hitam di atas kotak neon ber-radius dengan pendar halus. Wordmark "EZ" putih diikuti "Unfollow" berwarna neon; selalu tampil di atas hitam.
- **Favicon:** kotak hitam ber-radius dengan tanda *user-minus* neon (`public/favicon.svg`); `theme-color` peramban `#0A0A0A`.

## 8. Grafik

- Kanvas hitam. Dua seri: **Followers** (garis utuh `neon`, titik bulat) dan **Following** (garis putus-putus `cyan`, titik persegi). Perbedaan tidak hanya mengandalkan warna — bentuk garis dan titiknya berbeda.
- Garis bantu horizontal tipis `coal-line`; label sumbu `ash` 12 px.
- Tooltip saat hover/fokus menampilkan tanggal dan kedua nilai; setiap titik dapat difokus dengan keyboard dan punya label lengkap.
- Satu snapshot → titik tunggal dengan keterangan "impor lagi nanti untuk melihat perubahan".
- Tabel data tersedia sebagai alternatif ("Lihat sebagai tabel").

## 9. Gerak

- Durasi 150–220 ms, easing `cubic-bezier(.2,.8,.2,1)`.
- Dipakai untuk: transisi halaman (fade + geser 4 px), modal, laci navigasi, toast, batang aksi massal, isi progres, pertukaran warna tombol.
- `prefers-reduced-motion: reduce` mematikan seluruh animasi.

## 10. Aksesibilitas

- Seluruh aksi dapat dijalankan dengan keyboard. Cincin fokus dua nada — garis hitam 2 px ditambah bayangan neon 4 px — sehingga terlihat di atas putih, hitam, maupun neon.
- Tautan "Lewati ke konten utama" adalah perhentian Tab pertama.
- Landmark semantik (`aside`, `nav`, `main`, `footer`), satu `h1` per halaman, judul dokumen berganti per halaman.
- Tab memakai pola `tablist` (panah kiri/kanan, Home, End); pilihan tunggal memakai `radiogroup`.
- Tombol ikon memiliki `aria-label` yang menyebut akunnya; status penting diumumkan lewat `role="status"`.
- Informasi tidak disampaikan hanya dengan warna: badge selalu berteks, seri grafik berbeda bentuk.

## 11. Suara dan bahasa

- **Indonesia:** santai tapi rapi, memakai "kamu". Contoh: "Belum ada data. Impor file ekspor Instagram-mu untuk mulai."
- **English:** clear and friendly. Example: "No data yet. Import your Instagram export to get started."
- Istilah yang sudah lazim tetap dipakai apa adanya: *followers*, *following*, *follow back*, *unfollow*, *mute*.
- Tombol memakai kata kerja: "Impor data", "Tandai Sudah Ditinjau", "Buka Profil Instagram".
- Tidak menjanjikan hal yang tidak dilakukan aplikasi. Selalu jelas bahwa tindakan di Instagram dilakukan pengguna sendiri.
