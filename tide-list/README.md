# Tide List

Dashboard tugas pribadi: tugas per deadline, poin & level, kalender minggu/bulan, Pomodoro, lo-fi, dan Google Calendar (baca saja).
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
- XP dihitung dari tugas selesai (Work 10, Personal 6, Side quest 15), +50 per project yang semua tugasnya selesai, dan +5 per putaran fokus.
