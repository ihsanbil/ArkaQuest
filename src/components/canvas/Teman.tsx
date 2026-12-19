"use client";

// Teman sekelas di Pulau Arka. Posisi datang dari polling (±3 detik), jadi di
// antara dua polling karakter digerakkan halus menuju posisi terakhir yang
// diketahui (lerp) dan diberi animasi lari selama masih berpindah.

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { CHARACTERS, type CharacterId } from "@/lib/characters";
import { useGameStore } from "@/store/useGameStore";
import { Character, type AnimName } from "./Character";
import { playerPos } from "./Player";

/** Batas karakter teman yang digambar (model ber-rig cukup berat untuk laptop sekolah). */
const MAKS = { low: 4, mid: 8, high: 12 } as const;

export function TemanSet() {
  const teman = useGameStore((s) => s.teman);
  const quality = useGameStore((s) => s.quality);
  // Gambar teman yang paling dekat saja.
  const dekat = [...teman]
    .sort((a, b) => Math.hypot(a.x - playerPos.x, a.z - playerPos.z) - Math.hypot(b.x - playerPos.x, b.z - playerPos.z))
    .slice(0, MAKS[quality]);
  return (
    <>
      {dekat.map((t) => (
        <TemanSatu key={t.id} nama={t.nickname} character={t.character} x={t.x} z={t.z} />
      ))}
    </>
  );
}

const _tujuan = new THREE.Vector3();

function TemanSatu({ nama, character, x, z }: { nama: string; character: string; x: number; z: number }) {
  const grup = useRef<THREE.Group>(null);
  const badan = useRef<THREE.Group>(null);
  const anim = useRef<AnimName>("Unarmed_Idle");
  const id: CharacterId = CHARACTERS.some((c) => c.id === character) ? (character as CharacterId) : "rogue";

  useFrame((_, dt) => {
    const g = grup.current;
    if (!g) return;
    _tujuan.set(x, 0, z);
    const jarak = g.position.distanceTo(_tujuan);
    if (jarak > 30) g.position.copy(_tujuan); // baru muncul / berpindah jauh: langsung lompat
    else g.position.lerp(_tujuan, 1 - Math.exp(-2.5 * dt));
    anim.current = jarak > 0.4 ? "Running_A" : "Unarmed_Idle";
    if (badan.current && jarak > 0.4) {
      const hadap = Math.atan2(x - g.position.x, z - g.position.z);
      badan.current.rotation.y = THREE.MathUtils.damp(badan.current.rotation.y, hadap, 8, dt);
    }
    // Ketinggian: di dataran Puncak Candi teman berdiri di atas dataran.
    g.position.y = z < -55 && Math.abs(x) < 24 ? 2.4 : 0;
  });

  return (
    <group ref={grup} position={[x, 0, z]}>
      <group ref={badan}>
        <Character id={id} anim={anim} />
      </group>
      <Html position={[0, 2.1, 0]} center distanceFactor={10} zIndexRange={[10, 0]} pointerEvents="none">
        <div className="label-3d label-redup">{nama}</div>
      </Html>
    </group>
  );
}
