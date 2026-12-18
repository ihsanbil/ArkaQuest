"use client";

// Gapura Soal bergaya candi bentar (dua menara bertingkat) dengan tirai cahaya emas.
// Selama belum dijawab benar, tirai punya collider yang menghalangi jalan.
// Pemicu soal ada di Player.tsx (cek posisi), bukan sensor fisika — lebih sederhana.

import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useRef } from "react";
import * as THREE from "three";
import type { GateDef } from "@/lib/level/jalanParaPahlawan";
import { useGameStore } from "@/store/useGameStore";

const HALF_OPENING = 1.75; // setengah lebar celah gapura
const TIER_COLORS = ["#7E6A55", "#8C7B66", "#9A8A74"];

export function QuizGate({ gate }: { gate: GateDef }) {
  const solved = useGameStore((s) => s.gatesSolved > gate.index);
  const isNext = useGameStore((s) => s.gatesSolved === gate.index);
  const veil = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.MeshStandardMaterial>(null);
  const open = useRef(solved ? 1 : 0);

  useFrame((state, dt) => {
    // Tirai memudar & naik saat terbuka; ukiran berdenyut saat gapura ini giliran berikutnya.
    open.current = THREE.MathUtils.damp(open.current, solved ? 1 : 0, 3, dt);
    if (veil.current) {
      const m = veil.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.42 * (1 - open.current);
      veil.current.visible = m.opacity > 0.01;
      veil.current.position.y = 1.6 + open.current * 2;
    }
    if (glow.current) {
      const pulse = isNext ? 0.9 + Math.sin(state.clock.elapsedTime * 3) * 0.5 : solved ? 1.4 : 0.3;
      glow.current.emissiveIntensity = pulse;
    }
  });

  return (
    <group position={[0, gate.y, gate.z]}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (HALF_OPENING + 0.45), 0, 0]}>
          {/* Menara bertingkat menyempit ke atas */}
          {TIER_COLORS.map((color, t) => (
            <mesh key={t} position={[0, 0.7 + t * 1.25, 0]}>
              <boxGeometry args={[0.9 - t * 0.18, 1.3, 0.9 - t * 0.18]} />
              <meshStandardMaterial color={color} roughness={0.9} flatShading />
            </mesh>
          ))}
          {/* Lis emas tiap tingkat */}
          {[0, 1, 2].map((t) => (
            <mesh key={`lis${t}`} position={[0, 1.38 + t * 1.25, 0]}>
              <boxGeometry args={[0.96 - t * 0.18, 0.08, 0.96 - t * 0.18]} />
              <meshStandardMaterial ref={t === 0 ? glow : undefined} color="#D4AF37" emissive="#E09F3E" emissiveIntensity={0.5} />
            </mesh>
          ))}
          {/* Mahkota */}
          <mesh position={[0, 4.55, 0]}>
            <coneGeometry args={[0.32, 0.7, 4]} />
            <meshStandardMaterial color="#D4AF37" emissive="#E09F3E" emissiveIntensity={0.6} flatShading />
          </mesh>
        </group>
      ))}

      {/* Tirai cahaya */}
      <mesh ref={veil} position={[0, 1.6, 0]}>
        <planeGeometry args={[HALF_OPENING * 2, 3.2]} />
        <meshBasicMaterial color="#F6D77A" transparent opacity={0.42} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>

      {!solved && (
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[HALF_OPENING, 2, 0.15]} position={[0, 2, 0]} />
        </RigidBody>
      )}
      {/* Menara juga padat */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.45, 2.3, 0.45]} position={[-(HALF_OPENING + 0.45), 2.3, 0]} />
        <CuboidCollider args={[0.45, 2.3, 0.45]} position={[HALF_OPENING + 0.45, 2.3, 0]} />
      </RigidBody>
    </group>
  );
}
