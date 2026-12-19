"use client";

// Monster liar Pulau Arka ("Buto", raksasa dalam cerita rakyat Jawa) dan
// monster kiriman teman. Gerak monster dihitung di useFrame dengan cek jarak
// biasa (tanpa fisika): berkeliling di sekitar sarang, mengejar pemain yang
// mendekat, dan memulai duel saat menyentuh pemain. Aturan duel ada di store.

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { MONSTER_PULAU, type MonsterLiar } from "@/lib/world/worlds";
import { useGameStore } from "@/store/useGameStore";
import { playerPos } from "./Player";
import { bahanTanahLiat } from "./tanahLiat";

const JARAK_LIHAT = 10; // mulai mengejar
const JARAK_TANGKAP = 1.3; // duel dimulai
const BATAS_SARANG = 18; // terlalu jauh dari sarang → pulang
const LAJU_KEJAR = 3.6; // pemain berlari 6 m/s, jadi masih bisa kabur
const LAJU_JALAN = 1.4;

const _arah = new THREE.Vector3();
const putih = new THREE.MeshStandardMaterial({ color: "#FFF8E7", roughness: 0.9 });
const hitam = new THREE.MeshBasicMaterial({ color: "#1A0F08" });
const tanduk = bahanTanahLiat("#E8A83A");

/** Tubuh Buto low-poly: badan bulat, tanduk emas, mata besar, dua taring. */
function Buto({ warna, skala = 1 }: { warna: string; skala?: number }) {
  const kulit = useMemo(() => bahanTanahLiat(warna, { butir: 0.08 }), [warna]);
  return (
    <group scale={skala}>
      <mesh position={[0, 0.85, 0]} material={kulit} scale={[1, 0.92, 0.9]}>
        <icosahedronGeometry args={[0.8, 3]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0.42 * s, 1.62, 0.05]} rotation={[0, 0, -0.5 * s]} material={tanduk}>
            <coneGeometry args={[0.13, 0.5, 10]} />
          </mesh>
          <mesh position={[0.27 * s, 1.08, 0.62]} material={putih}>
            <sphereGeometry args={[0.17, 10, 8]} />
          </mesh>
          <mesh position={[0.27 * s, 1.08, 0.76]} material={hitam}>
            <sphereGeometry args={[0.07, 8, 6]} />
          </mesh>
          <mesh position={[0.16 * s, 0.62, 0.68]} rotation={[Math.PI, 0, 0]} material={putih}>
            <coneGeometry args={[0.07, 0.22, 4]} />
          </mesh>
          {/* Lengan pendek */}
          <mesh position={[0.82 * s, 0.75, 0.1]} material={kulit}>
            <sphereGeometry args={[0.24, 16, 12]} />
          </mesh>
          {/* Kaki bulat */}
          <mesh position={[0.32 * s, 0.14, 0.1]} scale={[1, 0.6, 1.2]} material={kulit}>
            <sphereGeometry args={[0.22, 14, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

type Keadaan = { pos: THREE.Vector3; tujuan: THREE.Vector3; ganti: number; badan: THREE.Group | null };

export function MonsterLiarSet() {
  return (
    <>
      {MONSTER_PULAU.map((m) => (
        <MonsterSatu key={m.id} m={m} />
      ))}
    </>
  );
}

function MonsterSatu({ m }: { m: MonsterLiar }) {
  const grup = useRef<THREE.Group>(null);
  const k = useRef<Keadaan>({ pos: new THREE.Vector3(...m.pos), tujuan: new THREE.Vector3(...m.pos), ganti: 0, badan: null });

  useFrame(({ clock }, rawDt) => {
    const g = grup.current;
    if (!g) return;
    const dt = Math.min(rawDt, 1 / 30);
    const s = useGameStore.getState();
    const t = clock.elapsedTime;
    const st = k.current;

    // Sedang kabur (kalah duel) atau mundur sebentar (menang duel).
    const sisaKO = (s.monsterKO[m.id] ?? 0) - Date.now();
    const ko = sisaKO > 0;
    // Kalah duel (KO 40 detik): menghilang, muncul lagi 6 detik terakhir sambil pulang.
    // Menang duel (KO 5 detik): tetap terlihat, mundur ke sarang.
    g.visible = sisaKO <= 6000;
    if (ko) {
      st.pos.lerp(_arah.set(...m.pos), Math.min(1, dt * 0.8)); // pulang ke sarang
      g.position.copy(st.pos);
      return;
    }

    const beku = s.phase !== "playing" || !!s.quiz || !!s.dialog || !!s.duel || !!s.serangan || s.guardian.active;
    const dx = playerPos.x - st.pos.x;
    const dz = playerPos.z - st.pos.z;
    const jarak = Math.hypot(dx, dz);
    const dariSarang = Math.hypot(st.pos.x - m.pos[0], st.pos.z - m.pos[2]);
    // Monster hanya mengejar bila sudah ada soal untuk diulang (pemain sudah menjawab ≥ 1 soal).
    const kejar = !beku && s.solved > 0 && jarak < JARAK_LIHAT && dariSarang < BATAS_SARANG && Math.abs(playerPos.y) < 1.5;

    if (kejar) {
      _arah.set(dx, 0, dz).normalize();
      st.pos.addScaledVector(_arah, LAJU_KEJAR * dt);
      if (jarak < JARAK_TANGKAP) s.mulaiDuel(m.id);
    } else if (!beku) {
      // Berkeliling: pilih titik acak di sekitar sarang setiap beberapa detik.
      if (t > st.ganti || st.pos.distanceTo(st.tujuan) < 0.3) {
        st.ganti = t + 3 + Math.random() * 3;
        st.tujuan.set(m.pos[0] + (Math.random() - 0.5) * 12, 0, m.pos[2] + (Math.random() - 0.5) * 12);
      }
      _arah.subVectors(st.tujuan, st.pos).setY(0);
      if (_arah.lengthSq() > 0.01) st.pos.addScaledVector(_arah.normalize(), LAJU_JALAN * dt);
    }
    g.position.set(st.pos.x, Math.abs(Math.sin(t * (kejar ? 9 : 4))) * (kejar ? 0.35 : 0.12), st.pos.z);
    const hadap = kejar ? Math.atan2(dx, dz) : Math.atan2(st.tujuan.x - st.pos.x, st.tujuan.z - st.pos.z);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, hadap, 6, dt);
  });

  return (
    <group ref={grup} position={m.pos}>
      <Buto warna={m.warna} />
    </group>
  );
}

/** Monster kiriman teman: berputar mengelilingi pemain selama serangan berlangsung. */
export function MonsterKiriman() {
  const sr = useGameStore((s) => s.serangan);
  const grup = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = grup.current;
    if (!g) return;
    const t = clock.elapsedTime * 1.6;
    g.position.set(playerPos.x + Math.sin(t) * 2.6, playerPos.y + Math.abs(Math.sin(t * 3)) * 0.3, playerPos.z + Math.cos(t) * 2.6);
    g.rotation.y = Math.atan2(playerPos.x - g.position.x, playerPos.z - g.position.z);
  });
  if (!sr || sr.hasil === "blocked") return null;
  return (
    <group ref={grup}>
      <Buto warna="#4B1F5E" skala={1.15} />
      <Html position={[0, 2.5, 0]} center distanceFactor={10} zIndexRange={[10, 0]} pointerEvents="none">
        <div className="label-3d label-emas">{sr.dari}</div>
      </Html>
    </group>
  );
}
