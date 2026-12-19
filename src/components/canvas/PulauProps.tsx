"use client";

// Benda khas Pulau Arka: prasasti soal, bendera Kota 1945, meriam Pesisir
// Benteng. Hanya menggambar keadaan dari store; aturan main ada di store.

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useRef } from "react";
import * as THREE from "three";
import { LAPANGAN_KOTA, type Prasasti, type Vec3 } from "@/lib/world/worlds";
import { useGameStore } from "@/store/useGameStore";

const batu = new THREE.MeshLambertMaterial({ color: "#B7A58A", flatShading: true });
const emas = new THREE.MeshLambertMaterial({ color: "#E2B93B", emissive: "#8A6A10", emissiveIntensity: 0.45 });
const besi = new THREE.MeshLambertMaterial({ color: "#3A3A3A" });
const kayu = new THREE.MeshLambertMaterial({ color: "#6B4423" });
const merah = new THREE.MeshLambertMaterial({ color: "#C0392B", side: THREE.DoubleSide });
const putih = new THREE.MeshLambertMaterial({ color: "#F5EFE6", side: THREE.DoubleSide });

// ---------- Prasasti ----------

export function PrasastiSet({ list }: { list: Prasasti[] }) {
  const lit = useGameStore((s) => s.prasastiLit);
  const candiOpen = useGameStore((s) => s.candiOpen);
  return (
    <>
      {list.map((p) => (
        <PrasastiBatu key={p.id} pos={p.pos} keadaan={lit.includes(p.id) ? "menyala" : candiOpen ? "padam" : "aktif"} />
      ))}
    </>
  );
}

/**
 * aktif   : belum dijawab, cahaya emas berdenyut + permata melayang (terlihat dari jauh)
 * menyala : sudah dijawab benar, tiang cahaya hijau
 * padam   : tidak diperlukan lagi (gerbang candi sudah terbuka)
 */
function PrasastiBatu({ pos, keadaan }: { pos: Vec3; keadaan: "aktif" | "menyala" | "padam" }) {
  const panel = useRef<THREE.MeshBasicMaterial>(null);
  const permata = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (panel.current && keadaan === "aktif") panel.current.opacity = 0.45 + Math.sin(t * 3) * 0.2;
    if (permata.current) {
      permata.current.position.y = 3 + Math.sin(t * 2 + pos[0]) * 0.15;
      permata.current.rotation.y = t * 1.5;
    }
  });
  const warnaPanel = keadaan === "menyala" ? "#8FD694" : keadaan === "aktif" ? "#FFD36B" : "#6B6B6B";
  return (
    <group position={pos}>
      <mesh position={[0, 0.15, 0]} material={batu}>
        <cylinderGeometry args={[1.3, 1.5, 0.3, 8]} />
      </mesh>
      <mesh position={[0, 1.15, 0]} material={batu}>
        <boxGeometry args={[1.2, 1.9, 0.45]} />
      </mesh>
      <mesh position={[0, 2.2, 0]} material={keadaan === "padam" ? batu : emas}>
        <boxGeometry args={[1.4, 0.2, 0.6]} />
      </mesh>
      {[1, -1].map((sisi) => (
        <mesh key={sisi} position={[0, 1.2, 0.235 * sisi]} rotation={[0, sisi > 0 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[0.85, 1.3]} />
          <meshBasicMaterial ref={sisi > 0 ? panel : undefined} color={warnaPanel} transparent opacity={keadaan === "padam" ? 0.25 : 0.6} />
        </mesh>
      ))}
      {keadaan === "aktif" && (
        <mesh ref={permata} material={emas}>
          <octahedronGeometry args={[0.3, 0]} />
        </mesh>
      )}
      {keadaan === "menyala" && (
        <mesh position={[0, 8, 0]}>
          <cylinderGeometry args={[0.35, 0.6, 14, 10, 1, true]} />
          <meshBasicMaterial color="#8FD694" transparent opacity={0.28} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.6, 1.1, 0.3]} position={[0, 1.1, 0]} />
      </RigidBody>
    </group>
  );
}

// ---------- Kota 1945 ----------

/** Bendera merah putih yang berkibar pelan (geser sudut kain). */
function Bendera({ pos, tinggi = 6, skala = 1 }: { pos: Vec3; tinggi?: number; skala?: number }) {
  const kain = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (kain.current) kain.current.rotation.y = Math.sin(clock.elapsedTime * 2 + pos[0]) * 0.25;
  });
  return (
    <group position={pos} scale={skala}>
      <mesh position={[0, tinggi / 2, 0]} material={putih}>
        <cylinderGeometry args={[0.07, 0.09, tinggi, 6]} />
      </mesh>
      <group ref={kain} position={[0, tinggi - 0.5, 0]}>
        <mesh position={[0.8, 0.2, 0]} material={merah}>
          <planeGeometry args={[1.6, 0.4]} />
        </mesh>
        <mesh position={[0.8, -0.2, 0]} material={putih}>
          <planeGeometry args={[1.6, 0.4]} />
        </mesh>
      </group>
    </group>
  );
}

export function KotaDekor() {
  // Bendera kecil di depan beberapa rumah + tiang bendera besar di lapangan.
  const kecil: Vec3[] = [
    [38.5, 0, -30], [54.5, 0, -14], [70.5, 0, 6], [38.5, 0, 18], [54.5, 0, 34], [70.5, 0, -30], [84.5, 0, 2], [38.5, 0, 2],
  ];
  return (
    <>
      <Bendera pos={LAPANGAN_KOTA} tinggi={10} skala={1.3} />
      <mesh position={[LAPANGAN_KOTA[0], 0.2, LAPANGAN_KOTA[2]]} material={batu}>
        <cylinderGeometry args={[1.6, 1.8, 0.4, 8]} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.3, 6, 0.3]} position={[LAPANGAN_KOTA[0], 6, LAPANGAN_KOTA[2]]} />
      </RigidBody>
      {kecil.map((p, i) => (
        <Bendera key={i} pos={p} tinggi={3.2} skala={0.8} />
      ))}
      <Papan pos={[24, 0, 8]} teks="Kota 1945" />
    </>
  );
}

// ---------- Pesisir Benteng ----------

export function BentengDekor() {
  const meriam: Vec3[] = [
    [-12, 0, 74], [-4, 0, 74], [4, 0, 74], [12, 0, 74],
  ];
  return (
    <>
      {meriam.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, 0.35, 0]} material={kayu}>
            <boxGeometry args={[1, 0.5, 1.4]} />
          </mesh>
          <mesh position={[0, 0.85, 0.5]} rotation={[Math.PI / 2 - 0.25, 0, 0]} material={besi}>
            <cylinderGeometry args={[0.22, 0.3, 1.8, 10]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0.55 * s, 0.3, 0]} rotation={[0, 0, Math.PI / 2]} material={kayu}>
              <cylinderGeometry args={[0.3, 0.3, 0.12, 10]} />
            </mesh>
          ))}
        </group>
      ))}
      <Bendera pos={[-20, 5, 74]} tinggi={3} />
      <Bendera pos={[20, 5, 74]} tinggi={3} />
      <Papan pos={[6, 0, 46]} teks="Pesisir Benteng" />
      <Papan pos={[-22, 0, 8]} teks="Hutan Gerilya" />
      <Papan pos={[6, 0, -40]} teks="Puncak Candi" />
    </>
  );
}

/** Papan penunjuk arah di persimpangan jalan. */
function Papan({ pos, teks }: { pos: Vec3; teks: string }) {
  return (
    <group position={pos}>
      <mesh position={[0, 1, 0]} material={kayu}>
        <boxGeometry args={[0.15, 2, 0.15]} />
      </mesh>
      <mesh position={[0, 2, 0]} material={kayu}>
        <boxGeometry args={[1.8, 0.6, 0.1]} />
      </mesh>
      <Html position={[0, 2.9, 0]} center distanceFactor={12} zIndexRange={[10, 0]} pointerEvents="none">
        <div className="label-3d label-kayu">{teks}</div>
      </Html>
    </group>
  );
}
