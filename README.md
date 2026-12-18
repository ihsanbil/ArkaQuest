# ArkaQuest ☀️

> *Arka* (Sanskerta/Kawi: matahari, cahaya pencerahan) + *Quest* (petualangan).
> Mengubah kuis menjadi perjalanan 3D untuk menemukan cahaya ilmu di balik setiap rintangan.

ArkaQuest adalah platform edukasi gamifikasi berbasis web 3D: mekanik kuis interaktif kelas digabung dengan lintasan *obstacle course* (*Quiz Obby*). Bisa dimainkan langsung di browser HP, tablet, maupun laptop, tanpa instalasi.

Nama repositori proyek: `project-arsa`.

## Dokumentasi Desain

| # | Dokumen | Isi |
|---|---|---|
| 01 | [Arsitektur Sistem](docs/01-arsitektur-sistem.md) | Diagram sistem, prinsip otoritas server, struktur folder, store, design tokens, keamanan |
| 02 | [Game Design Document](docs/02-gdd.md) | Pilar, core loop, kontrol, level, Quiz Gate, rumus skor, alur layar, arah visual & audio |
| 03 | [Skema Database & Realtime](docs/03-skema-database.md) | ERD, RLS, kontrak RPC, kanal realtime, format paket posisi |
| 04 | [Optimasi Performa Mobile](docs/04-optimasi-performa.md) | Anggaran performa, rendering, fisika, anti re-render, input sentuh, jaringan |
| 05 | [Roadmap](docs/05-roadmap.md) | Fase 0 (fondasi) → MVP single-player → backend → multiplayer → rilis |

Migrasi database: [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).

## Tech Stack

Next.js (App Router) · React Three Fiber · drei · Rapier · Zustand · Tailwind CSS · Supabase (Auth anonim, Postgres + RLS, RPC, Realtime, Storage)

## Palet

| Peran | Warna |
|---|---|
| Coklat Tua Sogan | `#2C1A11` `#3B2314` |
| Coklat Tanah / Kayu | `#6B4423` `#8B5A2B` |
| Krem Gading / Mori | `#F5EFE6` `#EAE0D5` |
| Emas Arka | `#D4AF37` `#E09F3E` |
| Benar (Hijau Daun Pisang) | `#2D6A4F` |
| Salah (Merah Terakota) | `#9B2226` |
