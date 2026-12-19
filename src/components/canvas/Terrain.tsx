"use client";

// Tanah, tebing, dan pohon sebuah dunia. Kotak-kotak dari data World menjadi
// collider cuboid (bukan trimesh) dan digambar dengan Instances per material.

import { Instance, Instances } from "@react-three/drei";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useMemo } from "react";
import * as THREE from "three";
import type { Box, Material, World } from "@/lib/world/worlds";

const COLORS: Record<Material, string> = {
  rumput: "#7CC461",
  tanah: "#D7A96B",
  tebing: "#9C8F7C",
  candi: "#B7A58A",
  plaza: "#C9B99B",
  pasir: "#EBD9A6",
  jalan: "#A89F91",
  rumah: "#F1E3C8",
  atap: "#B5562F",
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
          <meshLambertMaterial color={COLORS[material]} flatShading={material === "tebing"} />
          {boxes.map((b, i) => (
            <Instance key={i} position={b.pos} scale={b.size} />
          ))}
        </Instances>
      ))}
      {/* Lapisan tanah di sisi kotak rumput supaya tepi jurang terlihat berlapis */}
      <Instances limit={world.boxes.length}>
        <boxGeometry />
        <meshLambertMaterial color="#8A5A34" />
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
  const leafColors = useMemo(() => ["#3E9B4F", "#56B35A", "#2F8A48", "#6CC05E"].map((c) => new THREE.Color(c)), []);
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {world.trees.map(([x, z, s], i) => (
          <CuboidCollider key={i} position={[x, 1.2 * s, z]} args={[0.35 * s, 1.2 * s, 0.35 * s]} />
        ))}
      </RigidBody>
      <Instances limit={world.trees.length}>
        <cylinderGeometry args={[0.22, 0.32, 1, 6]} />
        <meshLambertMaterial color="#7A4E2D" />
        {world.trees.map(([x, z, s], i) => (
          <Instance key={i} position={[x, 0.9 * s, z]} scale={[s, 1.8 * s, s]} />
        ))}
      </Instances>
      <Instances limit={world.trees.length * 2}>
        <icosahedronGeometry args={[1, 0]} />
        <meshLambertMaterial flatShading />
        {world.trees.flatMap(([x, z, s], i) => [
          <Instance key={`a${i}`} position={[x, 2.6 * s, z]} scale={1.5 * s} color={leafColors[i % 4]} />,
          <Instance key={`b${i}`} position={[x + 0.3 * s, 3.6 * s, z - 0.2 * s]} scale={1 * s} color={leafColors[(i + 1) % 4]} />,
        ])}
      </Instances>
    </>
  );
}
