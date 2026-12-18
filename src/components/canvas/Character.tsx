"use client";

// Karakter KayKit (CC0) ber-rig. Mesh tiap karakter dan klip animasi disimpan
// terpisah (lihat tools/optimize-characters.mjs); klip diputar ke rig mana pun
// karena kelima karakter memakai nama tulang yang sama.

import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { CharacterId } from "@/lib/characters";

export type AnimName =
  | "Unarmed_Idle"
  | "Running_A"
  | "Walking_A"
  | "Jump_Start"
  | "Jump_Idle"
  | "Jump_Land"
  | "Hit_A"
  | "Cheer"
  | "Death_A"
  | "Interact"
  | "Sit_Floor_Idle";

/** Klip yang diputar sekali lalu berhenti di frame terakhir. */
const ONE_SHOT: ReadonlySet<AnimName> = new Set(["Jump_Start", "Jump_Land", "Hit_A", "Cheer", "Death_A", "Interact"]);

const MODEL_URL = (id: CharacterId) => `/models/characters/${id}.glb`;
const ANIM_URL = "/models/characters/animations.glb";
export const CHARACTER_SCALE = 0.8; // tinggi asli ±2,2 m → ±1,75 m

type Props = {
  id: CharacterId;
  /** Ditulis oleh Player setiap frame; Character menyilang-pudar (crossfade) saat berubah. */
  anim: RefObject<AnimName>;
  /** Skala tambahan (mis. Penjaga Candi raksasa). */
  scale?: number;
  /** Warna pengali material (mis. batu untuk Penjaga). Material di-clone agar karakter lain tidak ikut berubah. */
  tint?: string;
};

export function Character({ id, anim, scale = 1, tint }: Props) {
  const { scene } = useGLTF(MODEL_URL(id), false, true);
  const { animations } = useGLTF(ANIM_URL, false, true);
  // Clone agar satu model bisa dipakai banyak pemain tanpa berbagi tulang.
  const model = useMemo(() => cloneForPlayer(scene, tint), [scene, tint]);
  const root = useRef<THREE.Group>(null);
  const { actions } = useAnimations(animations, root);
  const current = useRef<AnimName | null>(null);

  useFrame(() => {
    const next = anim.current;
    if (!next || next === current.current) return;
    if (crossfade(actions, current.current, next)) current.current = next;
  });

  return (
    <group ref={root} scale={CHARACTER_SCALE * scale}>
      <primitive object={model} />
    </group>
  );
}

/** Clone dengan tulang sendiri; matikan frustum culling karena bounding box skinned mesh statis tidak akurat. */
function cloneForPlayer(scene: THREE.Object3D, tint?: string) {
  const model = cloneSkinned(scene);
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    if (tint) {
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.color.multiply(new THREE.Color(tint));
      mesh.material = mat;
    }
  });
  return model;
}

/** Pindah dari klip `from` ke `to` dengan crossfade 0,15 detik. Mengembalikan false jika klip tidak ada. */
function crossfade(actions: Record<string, THREE.AnimationAction | null>, from: AnimName | null, to: AnimName) {
  const action = actions[to];
  if (!action) return false;
  action.reset();
  if (ONE_SHOT.has(to)) {
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
  } else {
    action.setLoop(THREE.LoopRepeat, Infinity);
  }
  action.fadeIn(0.15).play();
  if (from) actions[from]?.fadeOut(0.15);
  return true;
}

export function preloadCharacter(id: CharacterId) {
  useGLTF.preload(MODEL_URL(id), false, true);
  useGLTF.preload(ANIM_URL, false, true);
}
