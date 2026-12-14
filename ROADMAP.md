# Roadmap — EZUnfollow

Rencana kerja dari fondasi sampai rilis, plus gagasan setelah v1.0.

Status: ✅ selesai · 🔄 berjalan · ⏳ menunggu · 💡 gagasan

---

## Fase 0 — Fondasi

| Status | Pekerjaan |
|--------|-----------|
| ✅ | Inspeksi repositori (`ezraanugrah/EZUnfollow-` kosong) |
| ✅ | `PRD.md` |
| ✅ | `ARCHITECTURE.md` |
| ✅ | `DESIGN_SYSTEM.md` |
| ✅ | `ROADMAP.md` |

## Fase 1 — Inti data

| Status | Pekerjaan |
|--------|-----------|
| ✅ | Struktur proyek React + Vite + TypeScript + Tailwind |
| ✅ | Normalisasi dan validasi username |
| ✅ | Parser ekspor JSON dan HTML (followers, following, like, komentar) |
| ✅ | Pembaca ZIP dengan perlindungan ZIP bomb |
| ✅ | Mesin analisis: relasi, perbandingan snapshot, rekomendasi |
| ✅ | Penyimpanan IndexedDB dan App Store |
| ✅ | Fixture sintetis dan data contoh |

## Fase 2 — Antarmuka

| Status | Pekerjaan |
|--------|-----------|
| ✅ | Tema hitam-putih-neon (lihat `DESIGN_SYSTEM.md`) |
| ✅ | Kerangka aplikasi: sidebar, top bar, laci mobile, logo user-minus |
| ✅ | Dashboard dan grafik perubahan |
| ✅ | Import Data: drag and drop, pratinjau, panduan Meta Accounts Center |
| ✅ | Import Data: tombol ke halaman ekspor resmi Instagram (login di Instagram, bukan di aplikasi) |
| ✅ | Followers, Following, Not Following Back, Mutual Followers |
| ✅ | Cleanup Manager: rekomendasi, antrean review, riwayat, progres |
| ✅ | Mode Unfollow Cepat: masukkan semua yang tidak follow back, antrean terpandu satu akun per layar |
| ✅ | Interaction Analyzer dengan "Data Tidak Tersedia" |
| ✅ | Feed Manager: daftar pertahankan/mute/unfollow, favorit, panduan |
| ✅ | History: snapshot, perbandingan, grafik pertumbuhan, log aktivitas |
| ✅ | Export CSV/JSON |
| ✅ | Settings: bahasa, penyimpanan, hapus data, privasi, disclaimer, tentang |
| ✅ | Bahasa Indonesia dan English |

## Fase 3 — Kualitas

| Status | Pekerjaan |
|--------|-----------|
| ✅ | Tes unit (parser, analisis, keamanan, ekspor) |
| ✅ | Tes integrasi (store, IndexedDB, komponen) |
| ✅ | Tes end-to-end dan responsif (Playwright) |
| ✅ | Build produksi dan pemeriksaan visual |

## Fase 4 — Rilis

| Status | Pekerjaan |
|--------|-----------|
| ✅ | `README.md` lengkap |
| ✅ | Push ke feature branch dan buka Pull Request |
| ✅ | Tinjauan dan persetujuan pemilik proyek (v1.0) |
| ✅ | Merge v1.0 ke `main` |
| ⏳ | Tinjauan dan merge Mode Unfollow Cepat (Pull Request terpisah) |
| ⏳ | Deploy produksi ke Vercel (setelah disetujui) |

---

## Setelah v1.0 (gagasan, belum dijadwalkan)

| Gagasan | Manfaat |
|---------|---------|
| 💡 PWA / mode offline penuh | Bisa dipasang di layar utama, jalan tanpa internet |
| 💡 Pulihkan dari cadangan JSON | Pindah perangkat tanpa kehilangan riwayat |
| 💡 Parsing di Web Worker | Antarmuka tetap responsif untuk ekspor sangat besar |
| 💡 Pembaca ZIP bertahap | Ekspor "semua data" berukuran beberapa GB tanpa memuat seluruh arsip |
| 💡 Penetapan jenis file manual | Mengimpor file yang namanya sudah diubah pengguna |
| 💡 Kategori ekspor lain | Permintaan follow tertunda, akun yang baru di-unfollow, teman dekat |
| 💡 Catatan per akun | Mengingat alasan mempertahankan atau melepas sebuah akun |
| 💡 Bahasa tambahan | Jangkauan lebih luas |

## Tidak akan dibuat

Hal berikut bertentangan dengan prinsip produk dan kebijakan Instagram, sehingga **tidak** masuk roadmap:

- Unfollow, remove follower, atau mute otomatis.
- Login Instagram, penyimpanan password/OTP, atau pemakaian session cookie.
- API privat, scraping, atau cara mengakali batasan Instagram.
- Iklan, analitik, atau pelacak pihak ketiga.
- Skor interaksi yang tidak bersumber dari data ekspor.
