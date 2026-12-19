"use client";

// Suasana siang Arka World: langit gradien (shader), matahari, kabut biru
// muda, dan permukaan air di dasar jurang. Semua prosedural, tanpa tekstur.

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Quality } from "@/store/useGameStore";

export const FOG_COLOR = "#E9E4D6";

export function Lighting({ quality }: { quality: Quality }) {
  const shadows = quality === "high";
  return (
    <>
      {/* Cahaya studio lembut seperti foto diorama: langit krem-biru, pantulan meja hangat */}
      <hemisphereLight args={["#F4F1E6", "#B98A66", 1.9]} />
      <directionalLight
        color="#FFE9C9"
        intensity={2.1}
        position={[-16, 26, 12]}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={4}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />
      <fog attach="fog" args={[FOG_COLOR, 40, 130]} />
    </>
  );
}

export function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color("#A9CFDA") },
          mid: { value: new THREE.Color("#DCEAE6") },
          bottom: { value: new THREE.Color(FOG_COLOR) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.55, h)) : mix(mid, bottom, smoothstep(0.0, -0.2, h));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  );
  const group = useRef<THREE.Group>(null);
  // Langit & matahari mengikuti kamera agar tidak pernah terlewati.
  useFrame(({ camera }) => group.current?.position.copy(camera.position));
  return (
    <group ref={group}>
      <mesh material={material} renderOrder={-1}>
        <sphereGeometry args={[160, 24, 16]} />
      </mesh>
      {/* Awan sederhana: kumpulan elips putih datar */}
      {[
        [-50, 40, -120, 1.2],
        [30, 46, -130, 1],
        [80, 38, -60, 0.9],
        [-90, 44, -20, 1.1],
      ].map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]} scale={s} rotation={[0, Math.atan2(-x, -z), 0]}>
          {[
            [0, 0, 7],
            [-6, -1, 5],
            [6, -1.2, 5.5],
          ].map(([cx, cy, r], j) => (
            <mesh key={j} position={[cx, cy, 0]} scale={[1, 0.6, 0.6]}>
              <sphereGeometry args={[r, 16, 12]} />
              <meshStandardMaterial color="#FFFBF3" roughness={1} fog={false} emissive="#F3EADB" emissiveIntensity={0.55} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Air di dasar jurang: pemain yang jatuh terlihat jatuh ke sungai, bukan ke kehampaan. */
export function Water({ y = -10 }: { y?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera, clock }) => {
    if (!ref.current) return;
    ref.current.position.x = camera.position.x;
    ref.current.position.z = camera.position.z - 40;
    (ref.current.material as THREE.MeshLambertMaterial).emissiveIntensity = 0.15 + Math.sin(clock.elapsedTime) * 0.04;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]}>
      <planeGeometry args={[400, 400]} />
      <meshLambertMaterial color="#8DBAC4" emissive="#BFE0E4" emissiveIntensity={0.15} />
    </mesh>
  );
}
