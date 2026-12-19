"use client";

// Suasana siang Arka World: langit gradien (shader), matahari, kabut biru
// muda, dan permukaan air di dasar jurang. Semua prosedural, tanpa tekstur.

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Quality } from "@/store/useGameStore";

export const FOG_COLOR = "#CFE8F3";

export function Lighting({ quality }: { quality: Quality }) {
  const shadows = quality === "high";
  return (
    <>
      <hemisphereLight args={["#BFE3FF", "#5C8A3A", 1.5]} />
      <directionalLight
        color="#FFF1D6"
        intensity={2.4}
        position={[-14, 22, 10]}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />
      <fog attach="fog" args={[FOG_COLOR, 35, 120]} />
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
          top: { value: new THREE.Color("#4FA3E0") },
          mid: { value: new THREE.Color("#A8D8F0") },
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
      <mesh position={[-60, 70, -110]}>
        <circleGeometry args={[8, 32]} />
        <meshBasicMaterial color="#FFF8DC" fog={false} />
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
            <mesh key={j} position={[cx, cy, 0]} scale={[1, 0.45, 0.4]}>
              <sphereGeometry args={[r, 10, 8]} />
              <meshBasicMaterial color="#FFFFFF" fog={false} transparent opacity={0.9} />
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
      <meshLambertMaterial color="#3E9CC4" emissive="#7FD3F0" emissiveIntensity={0.15} />
    </mesh>
  );
}
