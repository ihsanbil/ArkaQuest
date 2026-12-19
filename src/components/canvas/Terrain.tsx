"use client";

// Tanah, tebing, dan pohon sebuah dunia. Kotak-kotak dari data World menjadi
// collider cuboid (bukan trimesh) dan digambar dengan Instances per material.

import { Instance, Instances } from "@react-three/drei";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useMemo } from "react";
import * as THREE from "three";
import type { Box, Material, World } from "@/lib/world/worlds";
import { bahanTanahLiat } from "./tanahLiat";

// Palet Diorama Tanah Liat: lumut, gerabah, krem, dan terakota.
const COLORS: Record<Material, string> = {
  rumput: "#7E9B45",
  tanah: "#D49A62",
  tebing: "#A88E76",
  candi: "#D9BE96",
  plaza: "#E6D2B0",
  pasir: "#F0DDB4",
  jalan: "#C9AE8C",
  rumah: "#F3E2C4",
  atap: "#C2643C",
};

export function Terrain({ world }: { world: World }) {
  const byMaterial = useMemo(() => {
    const map = new Map<Material, Box[]>();
    for (const b of world.boxes) map.set(b.material, [...(map.get(b.material) ?? []), b]);
    return [...map.entries()];
  }, [world]);

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {world.boxes.map((b, i) => (
          <CuboidCollider key={i} position={b.pos} args={[b.size[0] / 2, b.size[1] / 2, b.size[2] / 2]} />
        ))}
      </RigidBody>
      {byMaterial.map(([material, boxes]) => (
        <Instances key={material} limit={boxes.length}>
          <boxGeometry />
          <primitive object={bahanTanahLiat(COLORS[material], { butir: material === "rumput" ? 0.09 : 0.06 })} attach="material" />
          {boxes.map((b, i) => (
            <Instance key={i} position={b.pos} scale={b.size} />
          ))}
        </Instances>
      ))}
      {/* Alas terakota di bawah kotak rumput: pulau terlihat seperti diorama tanah liat di atas meja */}
      <Instances limit={world.boxes.length}>
        <boxGeometry />
        <primitive object={bahanTanahLiat("#C2643C", { butir: 0.08 })} attach="material" />
        {world.boxes
          .filter((b) => b.material === "rumput")
          .map((b, i) => (
            <Instance key={i} position={[b.pos[0], b.pos[1] - b.size[1] / 2 - 1.5, b.pos[2]]} scale={[b.size[0] - 0.4, 3, b.size[2] - 0.4]} />
          ))}
      </Instances>
      <Trees world={world} />
    </>
  );
}

/** Pohon low-poly: batang silinder + mahkota ikosahedron, digambar instanced. */
function Trees({ world }: { world: World }) {
  const leafColors = useMemo(() => ["#5E7D33", "#6E8B3D", "#4F6B2A", "#86A350"].map((c) => new THREE.Color(c)), []);
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {world.trees.map(([x, z, s], i) => (
          <CuboidCollider key={i} position={[x, 1.2 * s, z]} args={[0.35 * s, 1.2 * s, 0.35 * s]} />
        ))}
      </RigidBody>
      <Instances limit={world.trees.length}>
        <cylinderGeometry args={[0.24, 0.34, 1, 10]} />
        <primitive object={bahanTanahLiat("#8A5A3A")} attach="material" />
        {world.trees.map(([x, z, s], i) => (
          <Instance key={i} position={[x, 0.9 * s, z]} scale={[s, 1.8 * s, s]} />
        ))}
      </Instances>
      <Instances limit={world.trees.length * 2}>
        <icosahedronGeometry args={[1, 2]} />
        <primitive object={bahanTanahLiat("#ffffff", { butir: 0.1 })} attach="material" />
        {world.trees.flatMap(([x, z, s], i) => [
          <Instance key={`a${i}`} position={[x, 2.6 * s, z]} scale={1.5 * s} color={leafColors[i % 4]} />,
          <Instance key={`b${i}`} position={[x + 0.3 * s, 3.6 * s, z - 0.2 * s]} scale={1 * s} color={leafColors[(i + 1) % 4]} />,
        ])}
      </Instances>
    </>
  );
}
