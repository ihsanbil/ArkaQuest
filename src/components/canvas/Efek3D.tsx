"use client";

// Efek 3D dari bus `efek`: semburan partikel (satu InstancedMesh, tanpa alokasi
// per frame) dan angka melayang di atas kepala pemain. Semua kejadian datang dari
// store / Player lewat efek.kirim(), jadi komponen ini tidak tahu aturan game.

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { efek, gerakDikurangi, type Efek, type JenisEfek } from "@/lib/efek";
import { posisiPemain } from "@/lib/posisi";

const MAKS = 240;
const GRAV = 14;

type Partikel = { hidup: number; umur: number; p: THREE.Vector3; v: THREE.Vector3; skala: number; putar: number };

/** Jumlah, kecepatan, dan warna bawaan semburan per jenis kejadian. */
const RESEP: Record<JenisEfek, { n: number; laju: number; naik: number; warna: string; umur: number; skala: number }> = {
  benar: { n: 34, laju: 4.5, naik: 6, warna: "#F2C94C", umur: 1.1, skala: 0.16 },
  salah: { n: 14, laju: 2.5, naik: 2, warna: "#B8B0A6", umur: 0.7, skala: 0.12 },
  kena: { n: 26, laju: 5, naik: 3, warna: "#E5533D", umur: 0.8, skala: 0.14 },
  koin: { n: 12, laju: 2.6, naik: 4, warna: "#F2C94C", umur: 0.6, skala: 0.1 },
  prasasti: { n: 48, laju: 3.5, naik: 8, warna: "#F2C94C", umur: 1.5, skala: 0.15 },
  skill: { n: 24, laju: 3, naik: 5, warna: "#7FB7E0", umur: 0.9, skala: 0.12 },
  monsterKalah: { n: 40, laju: 6, naik: 5, warna: "#9BD17A", umur: 1.0, skala: 0.16 },
  mendarat: { n: 10, laju: 2.2, naik: 0.8, warna: "#C9B79C", umur: 0.45, skala: 0.13 },
  finis: { n: 80, laju: 7, naik: 10, warna: "#F2C94C", umur: 2.0, skala: 0.18 },
};

type Angka = { id: number; teks: string; warna: string; pos: [number, number, number] };

// Kolam partikel di tingkat modul: hanya ada satu Efek3D di layar.
const pool: Partikel[] = Array.from({ length: MAKS }, () => ({ hidup: 0, umur: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), skala: 0.1, putar: 0 }));

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export function Efek3D() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const ujung = useRef(0);
  const [angka, setAngka] = useState<Angka[]>([]);
  const idAngka = useRef(0);

  useEffect(() => {
    // Siapkan warna per partikel sejak awal supaya shader langsung memakai instanceColor.
    const m = mesh.current;
    if (!m) return;
    for (let i = 0; i < MAKS; i++) m.setColorAt(i, _c.set("#ffffff"));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);

  useEffect(() => {
    const semburkan = (e: Efek) => {
      const r = RESEP[e.jenis];
      const [ox, oy, oz] = e.pos ?? [posisiPemain.x, posisiPemain.y + (e.jenis === "mendarat" ? 0.05 : 1.2), posisiPemain.z];
      const kurangi = gerakDikurangi();
      const n = kurangi ? Math.ceil(r.n / 3) : r.n;
      _c.set(e.warna ?? r.warna);
      for (let i = 0; i < n; i++) {
        const idx = ujung.current;
        const k = pool[idx];
        ujung.current = (idx + 1) % MAKS;
        const a = Math.random() * Math.PI * 2;
        const laju = r.laju * (0.4 + Math.random() * 0.6);
        k.p.set(ox, oy, oz);
        k.v.set(Math.cos(a) * laju, r.naik * (0.5 + Math.random() * 0.7), Math.sin(a) * laju);
        k.umur = r.umur * (0.7 + Math.random() * 0.5);
        k.hidup = k.umur;
        k.skala = r.skala * (0.6 + Math.random() * 0.8);
        k.putar = Math.random() * 10;
        // Sedikit variasi terang-gelap supaya semburan tidak terlihat datar.
        mesh.current?.setColorAt(idx, _c.clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.2));
      }
      if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;

      if (e.teks) {
        const id = ++idAngka.current;
        const pos: [number, number, number] = [ox, oy + 1.1, oz];
        setAngka((xs) => [...xs.slice(-5), { id, teks: e.teks!, warna: e.warna ?? r.warna, pos }]);
        setTimeout(() => setAngka((xs) => xs.filter((x) => x.id !== id)), 1300);
      }
    };
    return efek.dengar(semburkan);
  }, []);

  useFrame((_, rawDt) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(rawDt, 1 / 30);
    let ada = false;
    for (let i = 0; i < MAKS; i++) {
      const k = pool[i];
      if (k.hidup <= 0) {
        _m.makeScale(0, 0, 0);
        m.setMatrixAt(i, _m);
        continue;
      }
      ada = true;
      k.hidup -= dt;
      k.v.y -= GRAV * dt;
      k.v.multiplyScalar(1 - dt * 1.5);
      k.p.addScaledVector(k.v, dt);
      k.putar += dt * 8;
      const t = Math.max(0, k.hidup / k.umur);
      _s.setScalar(k.skala * (t < 0.3 ? t / 0.3 : 1));
      _q.setFromEuler(_e.set(k.putar, k.putar * 0.7, 0));
      _m.compose(k.p, _q, _s);
      m.setMatrixAt(i, _m);
    }
    m.instanceMatrix.needsUpdate = true;
    m.visible = ada;
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[undefined, undefined, MAKS]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {angka.map((a) => (
        <Html key={a.id} position={a.pos} center zIndexRange={[30, 20]} style={{ pointerEvents: "none" }}>
          <div className="angka-melayang" style={{ color: a.warna }}>
            {a.teks}
          </div>
        </Html>
      ))}
    </>
  );
}
