"use client";

// Suasana golden hour: langit gradien (shader), matahari Arka, kabut krem,
// dan tugu cahaya di garis finis. Semua prosedural, tanpa tekstur.

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Level } from "@/lib/level/jalanParaPahlawan";

export const FOG_COLOR = "#F3E5AB";

export function Lighting() {
  return (
    <>
      <hemisphereLight args={["#FFE4B5", "#6B4423", 1.7]} />
      <directionalLight color="#FFE4B5" intensity={2.1} position={[-8, 12, 6]} />
      <fog attach="fog" args={[FOG_COLOR, 28, 95]} />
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
          top: { value: new THREE.Color("#E9B65E") },
          mid: { value: new THREE.Color("#F6DFA5") },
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
            vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, bottom, smoothstep(0.0, -0.25, h));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  );
  const sky = useRef<THREE.Mesh>(null);
  // Langit mengikuti kamera agar tidak pernah "terlewati".
  useFrame(({ camera }) => sky.current?.position.copy(camera.position));
  return (
    <mesh ref={sky} material={material} renderOrder={-1}>
      <sphereGeometry args={[150, 24, 16]} />
    </mesh>
  );
}

/** Matahari Arka: selalu di arah finis, sedikit di atas cakrawala. */
export function ArkaSun() {
  const sun = useRef<THREE.Group>(null);
  useFrame(({ camera }) => sun.current?.position.set(camera.position.x, camera.position.y + 22, camera.position.z - 120));
  return (
    <group ref={sun}>
      <mesh>
        <circleGeometry args={[9, 32]} />
        <meshBasicMaterial color="#FFF4D2" fog={false} />
      </mesh>
      <mesh position={[0, 0, -0.1]}>
        <circleGeometry args={[18, 32]} />
        <meshBasicMaterial color="#F7D27A" transparent opacity={0.35} fog={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Tugu cahaya di pelataran puncak. */
export function FinishBeacon({ level }: { level: Level }) {
  const beam = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (beam.current) (beam.current.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(state.clock.elapsedTime * 2) * 0.08;
  });
  const { z, y } = level.finish;
  return (
    <group position={[0, y, z - 3]}>
      {[0, 1, 2].map((t) => (
        <mesh key={t} position={[0, 0.3 + t * 0.6, 0]}>
          <cylinderGeometry args={[1.6 - t * 0.45, 1.7 - t * 0.45, 0.6, 8]} />
          <meshStandardMaterial color={t === 2 ? "#D4AF37" : "#8C7B66"} emissive={t === 2 ? "#E09F3E" : "#000"} emissiveIntensity={0.6} flatShading />
        </mesh>
      ))}
      <mesh ref={beam} position={[0, 12, 0]}>
        <cylinderGeometry args={[0.5, 0.9, 22, 12, 1, true]} />
        <meshBasicMaterial color="#FFE9A8" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
