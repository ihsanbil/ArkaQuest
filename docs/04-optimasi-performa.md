# 04 — Strategi Optimasi Performa Web 3D

Prioritas: **desktop/laptop sekolah dulu, HP tetap bisa dimainkan** (tier `low`).

## 1. Target & Anggaran

| Metrik | Low tier (HP Android kelas bawah) | Mid/High (laptop iGPU & desktop) |
|---|---|---|
| FPS | ≥ 30 stabil | 60 |
| Draw calls / frame | ≤ 80 | ≤ 200 |
| Segitiga terlihat | ≤ 80 rb | ≤ 300 rb |
| Memori tekstur GPU | ≤ 64 MB | ≤ 192 MB |
| JS awal (halaman `/`) | ≤ 120 KB gzip | — |
| Unduhan sebelum bisa main (`/petualangan`) | ≤ 2,5 MB (JS + WASM Rapier + karakter ±450 KB; tanpa tekstur/audio) | sama |
| Waktu ke lobi interaktif (4G) | ≤ 5 detik | — |

Anggaran ini dicek di setiap PR yang menambah aset (lihat §8).

## 2. Pemuatan & Ukuran Bundle

- **Halaman join (`/`) tanpa three.js sama sekali.** Hanya React + Tailwind; Canvas dimuat lewat `dynamic(() => import('@/components/canvas/GameScene'), { ssr: false })` di `/petualangan`. 
- **Karakter KayKit dirampingkan** (`tools/optimize-characters.mjs`): senjata/topi dibuang, 11 dari 76 animasi dipertahankan, animasi dipisah ke **satu `animations.glb` bersama** (rig kelima karakter identik), dan dikompres **meshopt**. Hasilnya ±3,6 MB → ±110 KB per karakter + 340 KB animasi.
- Lintasan dan gapura dibangun dari geometri prosedural (primitif + `ExtrudeGeometry`), tanpa file model.
- Warna material memakai **vertex color / warna solid** dari palet (kayu jati, terakota, batu candi, emas). Material yang sama dipakai bersama oleh semua modul → draw call turun. Kesan "tekstur" serat kayu/batik dibuat dengan shader noise sederhana di tier high saja.
- Karakter: ±6,5 rb segitiga, 41 tulang, 1 tekstur palet (16 KB). Model dimuat sekali lalu di-*clone* (`SkeletonUtils.clone`) per pemain; klip animasi dipakai bersama.
- Geometri dibuat **sekali** dan di-cache (`useMemo` di level modul), tidak pernah per frame.
- Rapier WASM dimuat paralel dengan chunk JS. Audio disintesis (0 KB) setelah interaksi pertama.

## 3. Rendering

**Konfigurasi Canvas**

```tsx
<Canvas
  dpr={quality === 'low' ? [1, 1.25] : [1, 2]}
  gl={{ antialias: quality !== 'low', powerPreference: 'high-performance', stencil: false }}
  shadows={quality === 'high'}
  camera={{ fov: 60, near: 0.1, far: 120 }}
>
  <PerformanceMonitor onDecline={() => degrade()} onIncline={() => upgrade()} />
  <AdaptiveDpr pixelated />
  ...
</Canvas>
```

- **Deteksi tier di awal** (`src/lib/device.ts`): `navigator.hardwareConcurrency`, `deviceMemory`, renderer GPU dari `WEBGL_debug_renderer_info`, dan ukuran layar → `low | mid | high`. `PerformanceMonitor` menurunkan/menaikkan tier secara dinamis bila FPS rata-rata turun.
- **Lighting murah, tampak hangat:** `hemisphereLight` + 1 `directionalLight`. Tanpa point light dinamis. Bayangan real-time hanya di tier *high*; tier lain memakai **blob shadow** (decal lingkaran transparan di bawah karakter) + ambient occlusion yang **di-bake** ke vertex color/lightmap modul.
- **Material:** `MeshLambertMaterial` / `MeshToonMaterial` untuk lingkungan di tier low (jauh lebih murah dari `MeshStandardMaterial`); emas memakai *emissive* + sedikit specular palsu, bukan environment map/reflection.
- **Fog = culling gratis:** fog menutup jarak jauh sehingga `camera.far` bisa pendek; frustum culling bawaan three.js membuang objek di luar pandangan.
- **Instancing:** pohon, batu, koin, dan ornamen berulang → `InstancedMesh` bila jumlahnya banyak. NPC (Ki Arka, Nyi Sekar, Penjaga) memakai karakter yang sama di-*clone*.
- **Post-processing:** nonaktif di low/mid. Bloom emas di tier high saja (resolusi setengah). Efek "cahaya" gapura di tier low dicapai dengan *additive sprite/billboard*, bukan bloom.
- **Langit:** satu mesh bola dengan shader gradien (tanpa HDRI).
- **Partikel** (konfeti daun emas, cahaya jawaban benar): satu `Points`/instanced quad, pool tetap ≤ 200 partikel, dimatikan pada mode "kurangi gerakan".

## 4. Fisika (Rapier)

- Pemain lokal: `RigidBody type="kinematicPosition"` + **`KinematicCharacterController`** (snap-to-ground, slope limit, autostep) — stabil di layar sentuh dan tidak "meluncur".
- Collider dunia memakai **bentuk primitif** (`cuboid`) yang dibangkitkan dari data `src/lib/world/worlds.ts` — **bukan** trimesh dari mesh visual.
- Interaksi, portal, jalur Simpang Tiga, pijakan jembatan, checkpoint & kill zone = **cek posisi** sederhana di loop Player (perbandingan angka), tanpa event fisika.
- NPC tidak masuk dunia fisika; biaya fisika konstan.
- `timeStep={1/60}` tetap, `interpolate` aktif; di tier low pertimbangkan `timeStep={1/45}`.

## 5. React & State (anti re-render)

- **Tidak ada `setState` di `useFrame`.** Posisi dan input disimpan di `ref` atau dibaca dari `useGameStore.getState()` per frame; store hanya diubah saat ada kejadian (masuk zona, menjawab, jatuh).
- `VirtualJoystick` menulis vektor ke `store.input` via `useGameStore.setState` **tanpa** komponen 3D berlangganan; `Player` membacanya di `useFrame`.
- HUD 2D berlangganan **selector sempit** dengan `useShallow`; info kelas hanya berubah tiap polling (3 detik).
- Hindari alokasi per frame: gunakan ulang `Vector3`/`Quaternion` sementara (`const _v = new Vector3()` di level modul).
- Panel soal adalah DOM biasa di atas canvas (bukan `<Html>` drei) → teks tajam, tanpa biaya transform 3D. Saat modal terbuka, `frameloop` dapat diturunkan (render saat ada animasi saja) untuk menghemat baterai.

## 6. Input Sentuh

- Joystick *floating* berbasis **Pointer Events** dengan `setPointerCapture`; multi-touch: joystick (kiri) dan lompat (kanan) dapat ditekan bersamaan.
- CSS `touch-action: none` di area kontrol, `overscroll-behavior: none` dan `user-select: none` di body arena untuk mencegah scroll/zoom/tarik-untuk-refresh.
- Viewport `100dvh` + `env(safe-area-inset-*)` agar tombol tidak tertutup notch/gesture bar.
- Haptik ringan (`navigator.vibrate(15)`) saat lompat/benar/salah bila didukung.
- Layar wajib *landscape* di HP? **Tidak** — dukung portrait dengan FOV lebih lebar; tampilkan saran rotasi saja.

## 7. Jaringan & Baterai

Rincian kuota di `03-skema-database.md` §6. Realtime tidak dipakai.
- Status kelas, poin, dan peringkat: **polling HTTP `get_room_state` tiap 3 detik**; monitor guru `room_monitor` tiap 3 detik.
- Soal berikutnya diambil lebih awal (prefetch satu soal) sehingga panel soal muncul tanpa menunggu jaringan.
- Jam klien dikoreksi dengan `server_now` dari setiap respons, jadi hitung mundur dan sisa waktu sama di semua perangkat.
- Gagal jaringan tidak menghentikan gerak: dunia tetap lokal, pesan galat tampil sebagai toast, dan token di `localStorage` memungkinkan masuk kembali setelah refresh.

## 8. Pengukuran

- Overlay debug (`?debug=1`): `r3f-perf` (FPS, draw calls, segitiga, memori GPU) — tidak ikut bundle produksi.
- **Perangkat uji wajib:** 1 Android kelas bawah (≤ 3 GB RAM), 1 iPhone lama (mis. iPhone 8/SE2 — Safari WebGL2), 1 tablet, 1 laptop iGPU.
- Lighthouse untuk halaman `/` (LCP < 2,5 s di 4G); `next build` menampilkan ukuran chunk `/petualangan`.
- Uji alur: skrip Playwright 1 guru + 2 siswa (lihat `03` §7). Uji beban dapat dilakukan dengan skrip Node yang memanggil `join_room` + `get_room_state` + `submit_answer` untuk 30–40 siswa bot.

## 9. Ringkasan Prioritas (dampak terbesar dulu)

1. Hanya satu karakter yang dihitung fisikanya; NPC tanpa fisika.
2. Tanpa shadow map real-time di mobile (blob shadow + AO baked).
3. Instancing lintasan + karakter dirampingkan (meshopt, animasi bersama).
4. Fog + jarak kamera pendek + chunking level.
5. Tidak ada re-render React per frame.
6. DPR adaptif + `PerformanceMonitor`.
