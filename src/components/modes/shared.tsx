"use client";

// Bagian bersama mode arcade (kurir, sungai, menara, benteng).
//   - Warna & huruf pilihan: pilihan A/B/C selalu punya warna yang sama di HUD
//     dan di dunia 3D, jadi siswa cukup mencocokkan warna, tidak perlu membaca dua kali.
//   - LaneInput: mengubah keyboard/joystick menjadi langkah kiri/kanan sekali tekan.
//   - Papan: penanda huruf besar di dunia 3D.

import { Html } from "@react-three/drei";
import type { ReactNode } from "react";
import * as THREE from "three";

export const HURUF = ["A", "B", "C"] as const;
/** Jingga emas · biru laut · ungu: mudah dibedakan, dan bukan hijau/merah (dipakai untuk benar/salah). */
export const WARNA = ["#E09F3E", "#2E86AB", "#8E5BB5"] as const;
export const WARNA_BENAR = "#3FA36B";
export const WARNA_SALAH = "#9B2226";

/** Material bersama per warna pilihan (dibuat sekali, dipakai semua mode). */
export const MAT_PILIHAN = WARNA.map((c) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.25 }));
export const MAT_BENAR = new THREE.MeshLambertMaterial({ color: WARNA_BENAR, emissive: WARNA_BENAR, emissiveIntensity: 0.6 });
export const MAT_SALAH = new THREE.MeshLambertMaterial({ color: "#5A5048", transparent: true, opacity: 0.35 });
export const MAT_EMAS = new THREE.MeshLambertMaterial({ color: "#E2B93B", emissive: "#8A6A10", emissiveIntensity: 0.45 });

export type Keys = { forward: boolean; back: boolean; left: boolean; right: boolean; jump: boolean };

/**
 * Langkah lajur sekali tekan: tahan tombol tidak membuat pemain melompat dua lajur.
 * Joystick layar sentuh dihitung sebagai tekan bila digeser lebih dari 60 %.
 */
export class LaneInput {
  private kiriLalu = false;
  private kananLalu = false;
  private lompatLalu = false;

  /** -1 = geser kiri, +1 = geser kanan, 0 = tidak ada langkah baru. */
  langkah(keys: Keys, joyX: number) {
    const kiri = keys.left || joyX < -0.6;
    const kanan = keys.right || joyX > 0.6;
    const hasil = kiri && !this.kiriLalu ? -1 : kanan && !this.kananLalu ? 1 : 0;
    this.kiriLalu = kiri;
    this.kananLalu = kanan;
    return hasil;
  }

  /** true hanya pada frame tombol lompat mulai ditekan. */
  lompat(keys: Keys, joyJump: boolean) {
    const tekan = keys.jump || joyJump;
    const baru = tekan && !this.lompatLalu;
    this.lompatLalu = tekan;
    return baru;
  }
}

/** Huruf pilihan besar yang selalu menghadap kamera. */
export function Papan({ position, huruf, warna, redup, benar, scale = 1 }: { position: [number, number, number]; huruf: string; warna: string; redup?: boolean; benar?: boolean; scale?: number }) {
  return (
    <Html position={position} center distanceFactor={14 * scale} zIndexRange={[10, 0]} pointerEvents="none">
      <div className="papan-huruf" style={{ background: benar ? WARNA_BENAR : warna, opacity: redup ? 0.3 : 1 }}>
        {redup ? "×" : huruf}
      </div>
    </Html>
  );
}

/** Label kecil mengambang (nama tempat, tujuan). */
export function Tanda({ position, children }: { position: [number, number, number]; children: ReactNode }) {
  return (
    <Html position={position} center distanceFactor={18} zIndexRange={[10, 0]} pointerEvents="none">
      <div className="label-3d label-emas">{children}</div>
    </Html>
  );
}

/** Pengacak deterministik: dekorasi yang sama setiap kali dunia dimuat. */
export function acak(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Bendera Merah Putih kecil di tiang (tanpa tekstur: dua kotak). */
export function Bendera({ position, tinggi = 3, skala = 1 }: { position: [number, number, number]; tinggi?: number; skala?: number }) {
  return (
    <group position={position} scale={skala}>
      <mesh position={[0, tinggi / 2, 0]}>
        <cylinderGeometry args={[0.04, 0.05, tinggi, 6]} />
        <meshLambertMaterial color="#D8D2C4" />
      </mesh>
      <mesh position={[0.45, tinggi - 0.2, 0]}>
        <boxGeometry args={[0.85, 0.28, 0.02]} />
        <meshLambertMaterial color="#C8102E" />
      </mesh>
      <mesh position={[0.45, tinggi - 0.48, 0]}>
        <boxGeometry args={[0.85, 0.28, 0.02]} />
        <meshLambertMaterial color="#F7F4EE" />
      </mesh>
    </group>
  );
}
