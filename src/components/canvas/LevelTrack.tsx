"use client";

// Lintasan dari data level: balok lantai (instanced per material) + lis emas di tepi.
// Collider: satu RigidBody tetap berisi CuboidCollider primitif (bukan trimesh).

import { Instance, Instances } from "@react-three/drei";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useMemo } from "react";
import type { Block, Level, MaterialKind } from "@/lib/level/jalanParaPahlawan";

const MATERIAL_COLOR: Record<MaterialKind, string> = {
  jati: "#7A4A26", // kayu jati tua
  bata: "#9C4A2E", // bata terakota
  candi: "#8C7B66", // batu candi andesit hangat
};

const TRIM = 0.08; // tebal lis emas

export function LevelTrack({ level }: { level: Level }) {
  const byMaterial = useMemo(() => {
    const groups: Record<MaterialKind, Block[]> = { jati: [], bata: [], candi: [] };
    for (const b of level.blocks) groups[b.material].push(b);
    return groups;
  }, [level]);

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {level.blocks.map((b, i) => (
          <CuboidCollider key={i} args={[b.size[0] / 2, b.size[1] / 2, b.size[2] / 2]} position={b.pos} />
        ))}
      </RigidBody>

      {(Object.keys(byMaterial) as MaterialKind[]).map((m) =>
        byMaterial[m].length === 0 ? null : (
          <Instances key={m} limit={byMaterial[m].length}>
            <boxGeometry />
            <meshStandardMaterial color={MATERIAL_COLOR[m]} roughness={0.85} flatShading />
            {byMaterial[m].map((b, i) => (
              <Instance key={i} position={b.pos} scale={b.size} />
            ))}
          </Instances>
        ),
      )}

      {/* Lis emas tipis di kedua sisi panjang setiap balok */}
      <Instances limit={level.blocks.length * 2}>
        <boxGeometry />
        <meshStandardMaterial color="#D4AF37" emissive="#E09F3E" emissiveIntensity={0.35} metalness={0.3} roughness={0.4} />
        {level.blocks.flatMap((b, i) => {
          const top = b.pos[1] + b.size[1] / 2 + TRIM / 2;
          return [-1, 1].map((side) => (
            <Instance
              key={`${i}${side}`}
              position={[b.pos[0] + side * (b.size[0] / 2 - TRIM / 2), top, b.pos[2]]}
              scale={[TRIM, TRIM, b.size[2]]}
            />
          ));
        })}
      </Instances>
    </>
  );
}
