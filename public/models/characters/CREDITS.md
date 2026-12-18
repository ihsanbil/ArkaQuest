# Kredit Aset Karakter

| Aset | Pembuat | Lisensi | Sumber |
|---|---|---|---|
| KayKit — Adventurers Character Pack 1.0 (Barbarian, Knight, Mage, Rogue, Rogue Hooded + animasi) | Kay Lousberg — www.kaylousberg.com | CC0 1.0 (domain publik), lihat `LICENSE-KayKit.txt` | github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 (commit `672074b`) |

Perubahan oleh tim ArkaQuest (`tools/optimize-characters.mjs`):
- Menghapus senjata, perisai, topi/helm, dan jubah.
- Menyimpan 11 dari 76 animasi: `Unarmed_Idle`, `Running_A`, `Walking_A`, `Jump_Start`, `Jump_Idle`, `Jump_Land`, `Hit_A`, `Cheer`, `Death_A`, `Interact`, `Sit_Floor_Idle`.
- Memisahkan animasi ke `animations.glb` (dipakai bersama semua karakter) dan mengompres dengan meshopt.
- Ukuran total turun dari ±18 MB menjadi ±900 KB.
