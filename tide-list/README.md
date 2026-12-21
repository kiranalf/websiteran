# Tide List

Dashboard tugas pribadi: tugas per deadline, poin & level, taman bunga, goal tahunan + quote, habit harian, halaman project, catatan, kalender minggu/bulan dengan hari libur, Pomodoro, lo-fi, dan Google Calendar (baca saja).
Tanpa build dan tanpa server backend. Data tugas tersimpan di `localStorage` browser kamu.

## Menjalankan

```bash
cd tide-list
python3 -m http.server 5173
```

Buka http://localhost:5173

## Menghubungkan Google Calendar

1. Buka https://console.cloud.google.com, buat project baru.
2. **APIs & Services → Library**: aktifkan **Google Calendar API**.
3. **APIs & Services → OAuth consent screen**: pilih External, isi nama app, tambahkan emailmu sebagai **Test user**.
4. **Credentials → Create credentials → OAuth client ID → Web application**.
   Di **Authorized JavaScript origins** tambahkan `http://localhost:5173` (dan alamat GitHub Pages kalau kamu deploy).
5. Salin **Client ID**, tempel di app pada bagian *Setup: Google Client ID*, klik **Save**, lalu **Connect Google Calendar**.

Izin yang diminta hanya `calendar.readonly`. Token tidak disimpan dan habis dalam sekitar 1 jam, jadi klik Connect lagi saat kedaluwarsa.

## Catatan

- Acara seharian yang berlangsung beberapa hari hanya muncul di hari pertamanya.
- Lo-fi dibuat langsung di browser (Web Audio), bukan file lagu.
- XP dihitung dari tugas selesai (Work 10, Personal 6, Side quest 15), +50 per project yang semua tugasnya selesai, +5 per putaran fokus, dan +3 per habit harian yang dicentang.
- Rating dan XP per task: tiap task punya rating 1–5 bintang dan XP sendiri. Rating menyarankan XP (3 bintang = XP standar kategori, bintang lain menaik/menurunkan sebanding), tapi kamu bebas mengetik XP apa saja, dan mengubahnya nanti lewat tombol pensil di task.
- Daily tracker: habit bisa diberi target hari (mis. 30). Habit bertarget otomatis muncul sebagai project quest dengan kotak Day 1..30 yang bisa dicentang. Semua kotak terisi = bonus +50 XP. XP per centang bisa diatur.
- Taman bunga: setiap level yang selesai (setiap 100 XP) menanam 1 bunga baru. Bunga tidak hilang walau XP berkurang.
- Hari libur nasional: tanggal tetap berlaku tiap tahun. Hari libur yang bergeser (Idul Fitri, Imlek, dll.) saya isi untuk 2026 dan 2027. Tanda `~` berarti perkiraan, cek ulang dengan SKB 3 Menteri resmi. Cuti bersama belum termasuk. Kamu bisa menambah hari spesial sendiri di bawah kalender.
- Project dan catatan punya halaman sendiri: `#/project/<nama>` dan `#/notes`.

## Penyimpanan data

Semua data (tugas, goal, habit, catatan, dll.) disimpan di `localStorage` browser, kunci `tidelist.v1`. Artinya:

- Tidak perlu server atau akun, tapi data hanya ada di browser dan perangkat yang kamu pakai. HP dan laptop tidak saling melihat data.
- Menghapus data situs/cache browser juga menghapus datanya.
- Batasnya sekitar 5 MB, cukup untuk ribuan catatan teks.
- Gunakan **Download backup** di bagian bawah halaman secara berkala, dan **Restore backup** untuk memulihkan atau memindahkan data ke perangkat lain.
- Untuk sinkron otomatis antar perangkat butuh database online (mis. Firebase atau Supabase).
