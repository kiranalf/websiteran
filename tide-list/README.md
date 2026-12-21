# Ran's Room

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
- Kesulitan dan XP per task: pilih Super easy sampai Super hard (ditampilkan sebagai 1–5 bintang di daftar). Kesulitan menyarankan XP (Normal = XP standar kategori, yang lain naik/turun sebanding), tapi kamu bebas mengetik XP apa saja, dan mengubahnya nanti lewat tombol pensil di task.
- Daily tracker: habit bisa diberi target hari (mis. 30). Habit bertarget otomatis muncul sebagai project quest dengan kotak Day 1..30 yang bisa dicentang. Semua kotak terisi = bonus +50 XP. XP per centang bisa diatur.
- Taman bunga: setiap level yang selesai (setiap 100 XP) menanam 1 bunga baru. Bunga tidak hilang walau XP berkurang.
- Hari libur nasional: tanggal tetap berlaku tiap tahun. Hari libur yang bergeser (Idul Fitri, Imlek, dll.) saya isi untuk 2026 dan 2027. Tanda `~` berarti perkiraan, cek ulang dengan SKB 3 Menteri resmi. Cuti bersama belum termasuk. Kamu bisa menambah hari spesial sendiri di bawah kalender.
- Kalender: centang task langsung di kalender, klik namanya untuk mengubah/menghapus (popup seperti Google Calendar), atau tekan `+` untuk menambah task di hari itu. Semuanya adalah task yang sama dengan daftar task.
- Pomodoro punya mode Custom (1–180 menit) dan kartu terpisah dari Lo-fi radio: bertumpuk di kolom kanan pada layar lebar, berdampingan di bawah daftar task pada layar sempit.
- Catatan: tiap catatan punya Folder, Category, Project, dan Tags (pisahkan dengan koma). Daftar dikelompokkan per folder dan bisa difilter berdasarkan folder, kategori, tag, atau project. Catatan yang terhubung ke project muncul di halaman project itu.
- Gratitude jar (tab di halaman Notes): satu toples menampung 30 pesan syukur, tiap pesan menjadi satu item lucu. Toples yang penuh masuk ke Collection dan toples baru dimulai dengan tema lain (Seashells, Flower garden, Sweet shop, Night sky, lalu berulang). Klik item untuk membaca pesannya.
- Project dan catatan punya halaman sendiri: `#/project/<nama>` dan `#/notes`.

## Penyimpanan data

Semua data (tugas, goal, habit, catatan, dll.) disimpan di `localStorage` browser, kunci `tidelist.v1`. Artinya:

- Tidak perlu server atau akun, tapi data hanya ada di browser dan perangkat yang kamu pakai. HP dan laptop tidak saling melihat data.
- Menghapus data situs/cache browser juga menghapus datanya.
- Batasnya sekitar 5 MB, cukup untuk ribuan catatan teks.
- Gunakan **Download backup** di bagian bawah halaman secara berkala, dan **Restore backup** untuk memulihkan atau memindahkan data ke perangkat lain.
- Untuk sinkron otomatis antar perangkat butuh database online (mis. Firebase atau Supabase).

## Editor catatan, nama jar, urutan halaman
- Editor catatan ada di kiri dan bisa diperbesar dengan tombol Expand (daftar catatan disembunyikan saat diperbesar). Toolbar: Bold, Italic, Underline, Strikethrough, Heading, daftar bullet/angka, kutipan, Link, Picture, dan hapus format. Tempel gambar (Ctrl/Cmd+V) juga bisa.
- Link atau lampiran: untuk PDF/Word, unggah dulu ke Google Drive lalu tempel link berbagi lewat tombol Link. Gambar dikecilkan dan disimpan di browser (localStorage), jadi banyak gambar besar bisa memenuhi penyimpanan.
- Nama jar bisa diganti dengan mengetik di judul jar. Nama kosong mengembalikan nama bawaan.
- Daily tracker kini berada di atas daftar task.

## Tasks List digabung
- Satu kartu dengan tiga tampilan: **List**, **Week**, **Month**. Filter Work/Personal/Side quest berlaku di semuanya.
- List bisa dikelompokkan menurut **Deadline** atau **Priority** (bintang 1-5, dari yang tertinggi). Task yang sudah selesai disembunyikan di List, tetapi tetap tampil (dicoret) di Week dan Month.
- Menu pilihan (Category, Difficulty) kini memakai gaya yang sama di semua browser, termasuk Safari.

## Project Quest, Priority, Book Tracker
- **Priority** menggantikan Difficulty: Lowest, Low, Normal, High, Highest (tetap tampil 1-5 bintang dan menyarankan XP).
- Kartu Project quests di Home hanya menampilkan **3 project teratas** yang belum selesai, diurutkan menurut priority. Priority project bisa diatur di halaman project, atau otomatis mengikuti task terbuka dengan priority tertinggi.
- Tab **Project Quest** (#/quests) berisi semua project, lemari trofi untuk project yang selesai, dan form project baru.
- Tab **Books** (#/books): rak buku bergambar. Klik buku untuk membuka halamannya: info (penulis, genre, halaman, penerbit, tahun, link), progres halaman, rating bintang, kutipan favorit, dan catatan. Catatan buku juga muncul di tab Notes (folder Books, dengan kolom Book). Selesai membaca buku memberi +20 XP.

## Pembaruan: edit nama, ISBN, cover
- Nama project bisa diganti langsung di halaman project (semua task, tracker, dan catatan ikut berpindah). Tahun di "Goals for" juga bisa diubah.
- Buku: masukkan ISBN lalu tekan Look up (atau "Fill from internet" di halaman buku) untuk mengisi judul, penulis, halaman, penerbit, tahun, dan cover dari Google Books / Open Library. Hanya nomor ISBN yang dikirim ke layanan itu, jadi butuh internet.
- Cover buku bisa diunggah sendiri (Upload cover) dan disimpan di browser.
- Tampilan baris task, halaman project, dan halaman buku disesuaikan untuk layar HP.

## Navigasi, Gratitude Jar, Project, Paused
- Tombol Home, Project, Books, Notes, dan Gratitude Jar kini jadi dock shortcut di sisi kanan layar (di HP berpindah ke bilah bawah).
- Gratitude Jar punya halaman sendiri (#/jar), terpisah dari Notes. Di Home ada kartu Gratitude Jar ringkas dengan toples saat ini dan kolom pesan.
- Tab Project (#/projects) mengelompokkan project menjadi Work, Personal, dan Side Quest. Tipe project dipilih saat membuat project atau di halaman project (kalau tidak, mengikuti kategori task terbanyak).
- Buku punya status Paused. Daftar buku (Reading, Want to Read, Paused, Finished) ada di kartu My Books di bawah rak, menampilkan 3 buku per grup dengan tombol See More.
- Judul "Ran's Room" di header bisa diganti (tombol pensil) dan tetap menjadi link ke Home. Judul kartu dan label memakai huruf besar di awal setiap kata.

## Editor Notes

- Notes: tombol Save mengosongkan Editor lagi; catatan baru dibuat saat mulai mengetik.
- Nama situs default sekarang "Ran's Room".
