"use client";

// Benda-benda yang bereaksi pada permainan: koin, NPC, gerbang berprasasti,
// Simpang Tiga, Jembatan Persatuan, Penjaga Candi, dan portal alun-alun.
// Komponen ini hanya MENGGAMBAR keadaan dari store; aturan main ada di store.

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { CharacterId } from "@/lib/characters";
import { BRIDGE, GATE_HALF_OPENING, PATHS, type Vec3, type World } from "@/lib/world/worlds";
import { IDX } from "@/lib/paket";
import { useGameStore } from "@/store/useGameStore";
import { Character, type AnimName } from "./Character";
import { playerPos } from "./Player";

const LETTERS = ["A", "B", "C", "D"];
const gold = new THREE.MeshLambertMaterial({ color: "#E2B93B", emissive: "#8A6A10", emissiveIntensity: 0.45 });
const stone = new THREE.MeshLambertMaterial({ color: "#B7A58A", flatShading: true });
const wood = new THREE.MeshLambertMaterial({ color: "#8B5A2B" });

/** Label 3D berbentuk papan kayu kecil (HTML, tajam di semua resolusi). */
function Label({ position, children, tone = "kayu" }: { position: Vec3; children: React.ReactNode; tone?: "kayu" | "emas" | "redup" }) {
  return (
    <Html position={position} center distanceFactor={10} zIndexRange={[10, 0]} pointerEvents="none">
      <div className={`label-3d label-${tone}`}>{children}</div>
    </Html>
  );
}

// ---------- Koin ----------

export function Coins({ world }: { world: World }) {
  const collected = useGameStore((s) => s.run.coins);
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => group.current?.children.forEach((c) => (c.rotation.y += dt * 2.5)));
  return (
    <group ref={group}>
      {world.coins
        .filter((c) => !collected.includes(c.id))
        .map((c) => (
          <mesh key={c.id} position={c.pos} rotation={[Math.PI / 2, 0, 0]} material={gold}>
            <cylinderGeometry args={[0.38, 0.38, 0.1, 16]} />
          </mesh>
        ))}
    </group>
  );
}

// ---------- NPC ----------

export function Npc({ id, name, character, pos, faceYaw = 0, highlight }: { id: string; name: string; character: CharacterId; pos: Vec3; faceYaw?: number; highlight: boolean }) {
  const anim = useRef<AnimName>("Unarmed_Idle");
  const marker = useRef<THREE.Mesh>(null);
  const talking = useGameStore((s) => s.dialog !== null && s.nearInteract === id);
  useEffect(() => {
    anim.current = talking ? "Interact" : "Unarmed_Idle";
  }, [talking]);
  useFrame(({ clock }) => {
    if (marker.current) {
      marker.current.position.y = 2.35 + Math.sin(clock.elapsedTime * 3) * 0.1;
      marker.current.rotation.y = clock.elapsedTime * 1.5;
    }
  });
  return (
    <group position={pos}>
      <group rotation={[0, faceYaw, 0]}>
        <Character id={character} anim={anim} />
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.4, 0.9, 0.4]} position={[0, 0.9, 0]} />
      </RigidBody>
      {highlight && (
        <mesh ref={marker} material={gold}>
          <octahedronGeometry args={[0.22, 0]} />
        </mesh>
      )}
      <Label position={[0, 2.05, 0]} tone="redup">
        {name}
      </Label>
    </group>
  );
}

// ---------- Gerbang berprasasti (Unlock the Gate) ----------

export function UnlockGate({ z, y = 0, name, open }: { z: number; y?: number; name: string; open: boolean }) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const glow = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }, dt) => {
    const target = open ? 1.75 : 0; // daun pintu berayun ±100°
    if (left.current) left.current.rotation.y = THREE.MathUtils.damp(left.current.rotation.y, target, 3, dt);
    if (right.current) right.current.rotation.y = THREE.MathUtils.damp(right.current.rotation.y, -target, 3, dt);
    if (glow.current) glow.current.opacity = open ? 0 : 0.35 + Math.sin(clock.elapsedTime * 3) * 0.15;
  });
  const h = GATE_HALF_OPENING;
  return (
    <group position={[0, y, z]}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (h + 0.6), 0, 0]}>
          {[0, 1, 2].map((t) => (
            <mesh key={t} position={[0, 1.1 + t * 1.6, 0]} material={t === 2 ? gold : stone}>
              <boxGeometry args={[1.3 - t * 0.25, 1.6, 1.6 - t * 0.25]} />
            </mesh>
          ))}
          <mesh position={[0, 5.2, 0]} material={stone}>
            <coneGeometry args={[0.55, 1, 4]} />
          </mesh>
        </group>
      ))}
      {/* Daun pintu berengsel di tepi menara */}
      <group ref={left} position={[-h, 0, 0]}>
        <mesh position={[h / 2, 1.8, 0]} material={wood}>
          <boxGeometry args={[h, 3.6, 0.25]} />
        </mesh>
        <mesh position={[h / 2, 1.8, 0.14]} material={gold}>
          <boxGeometry args={[h * 0.7, 0.18, 0.04]} />
        </mesh>
      </group>
      <group ref={right} position={[h, 0, 0]}>
        <mesh position={[-h / 2, 1.8, 0]} material={wood}>
          <boxGeometry args={[h, 3.6, 0.25]} />
        </mesh>
        <mesh position={[-h / 2, 1.8, 0.14]} material={gold}>
          <boxGeometry args={[h * 0.7, 0.18, 0.04]} />
        </mesh>
      </group>
      {!open && (
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[h, 2, 0.3]} position={[0, 2, 0]} />
        </RigidBody>
      )}
      {/* Prasasti di depan gerbang */}
      <group position={[-2.4, 0, 1.6]} rotation={[0, 0.35, 0]}>
        <mesh position={[0, 0.7, 0]} material={stone}>
          <boxGeometry args={[1, 1.4, 0.35]} />
        </mesh>
        <mesh position={[0, 0.75, 0.19]}>
          <planeGeometry args={[0.7, 0.9]} />
          <meshBasicMaterial ref={glow} color="#FFD36B" transparent opacity={0.4} />
        </mesh>
      </group>
      <Label position={[0, 4.6, 0.8]} tone={open ? "redup" : "emas"}>
        {name}
      </Label>
    </group>
  );
}

// ---------- Simpang Tiga (Choose Your Path) ----------

export function PathFork() {
  const collapsed = useGameStore((s) => s.pathCollapsed);
  const solved = useGameStore((s) => s.pathSolved);
  const soal = useGameStore((s) => s.soal[IDX.simpangTiga]);
  const kunci = useGameStore((s) => s.kunci[IDX.simpangTiga]);
  return (
    <>
      {PATHS.xs.map((x, i) => (
        <group key={i}>
          <FragileSlab
            pos={[x, -1, (PATHS.fragileFrom + PATHS.fragileTo) / 2]}
            size={[PATHS.width, 2, PATHS.fragileFrom - PATHS.fragileTo]}
            collapsed={collapsed.includes(i)}
            glow={solved && i === kunci}
            color="#D7A96B"
          />
          {/* Gapura kecil berpapan jawaban di mulut jalur */}
          <group position={[x, 0, PATHS.labelZ]}>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 1.7, 1.5, 0]} material={wood}>
                <boxGeometry args={[0.25, 3, 0.25]} />
              </mesh>
            ))}
            <mesh position={[0, 3, 0]} material={gold}>
              <boxGeometry args={[3.8, 0.25, 0.3]} />
            </mesh>
            <Label position={[0, 3.7, 0]} tone={collapsed.includes(i) ? "redup" : "kayu"}>
              <b>{LETTERS[i]}</b>
              {soal?.choices[i] ?? "..."}
            </Label>
          </group>
        </group>
      ))}
    </>
  );
}

/** Lempeng tanah yang runtuh 0,35 detik setelah ditandai (sempat terlihat retak). */
function FragileSlab({ pos, size, collapsed, glow, color }: { pos: Vec3; size: Vec3; collapsed: boolean; glow: boolean; color: string }) {
  const [gone, setGone] = useState(collapsed);
  const mesh = useRef<THREE.Mesh>(null);
  const fall = useRef(0);
  useEffect(() => {
    if (!collapsed) return;
    const t = setTimeout(() => setGone(true), 350);
    return () => clearTimeout(t);
  }, [collapsed]);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    if (collapsed && !gone) m.position.x = pos[0] + Math.sin(performance.now() / 25) * 0.06; // bergetar
    if (gone && fall.current < 30) {
      fall.current += dt * 18;
      m.position.y = pos[1] - fall.current;
      m.visible = fall.current < 25;
    }
  });
  return (
    <>
      <mesh ref={mesh} position={pos}>
        <boxGeometry args={size} />
        <meshLambertMaterial color={glow ? "#8FD694" : color} emissive={glow ? "#2D6A4F" : "#000000"} emissiveIntensity={0.4} />
      </mesh>
      {!gone && (
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider position={pos} args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
        </RigidBody>
      )}
    </>
  );
}

// ---------- Jembatan Persatuan (Knowledge Bridge) ----------

export function KnowledgeBridge() {
  const row = useGameStore((s) => s.bridgeRow);
  const fallen = useGameStore((s) => s.bridgeFallen);
  const soalList = useGameStore((s) => s.soal);
  const kunci = useGameStore((s) => s.kunci);
  return (
    <>
      {BRIDGE.rows.map((rz, r) => {
        const soal = soalList[IDX.jembatan[r]];
        return BRIDGE.xs.map((bx, c) => (
          <group key={`${r}-${c}`}>
            <FragileSlab
              pos={[bx, -0.3, rz]}
              size={[BRIDGE.size, 0.6, BRIDGE.size]}
              collapsed={fallen.includes(`${r}-${c}`)}
              glow={r < row && c === kunci[IDX.jembatan[r]]}
              color="#C9A36B"
            />
            {r === row && !fallen.includes(`${r}-${c}`) && (
              <Label position={[bx, 1.6, rz]}>
                <b>{LETTERS[c]}</b>
                {soal?.choices[c] ?? "..."}
              </Label>
            )}
          </group>
        ));
      })}
      {/* Tiang tali di tepi jurang sebagai penanda jembatan */}
      {[-80, -94].flatMap((z) =>
        [-6, 6].map((x) => (
          <mesh key={`${x}${z}`} position={[x, 0.8, z]} material={wood}>
            <cylinderGeometry args={[0.15, 0.15, 1.6, 6]} />
          </mesh>
        )),
      )}
    </>
  );
}

// ---------- Penjaga Candi (Guardian Battle) ----------

const GUARDIAN_POS: Vec3 = [0, 0, -134];

export function Guardian({ pos = GUARDIAN_POS }: { pos?: Vec3 }) {
  const anim = useRef<AnimName>("Unarmed_Idle");
  const orb = useRef<THREE.Mesh>(null);
  const wave = useRef<THREE.Mesh>(null);
  const body = useRef<THREE.Group>(null);
  const seen = useRef({ attack: -1, gAttack: -1, orbT: 9, waveT: 9 });
  const defeated = useGameStore((s) => s.guardian.defeated);

  useFrame((_, dt) => {
    const s = useGameStore.getState();
    const k = seen.current;
    if (k.attack < 0) {
      k.attack = s.fx.attack;
      k.gAttack = s.fx.guardianAttack;
    }
    if (s.fx.attack !== k.attack) {
      k.attack = s.fx.attack;
      k.orbT = 0;
    }
    if (s.fx.guardianAttack !== k.gAttack) {
      k.gAttack = s.fx.guardianAttack;
      k.waveT = 0;
      anim.current = "Interact";
    }
    // Bola cahaya pemain melesat ke dada Penjaga dalam 0,5 detik.
    if (orb.current) {
      k.orbT += dt;
      const t = Math.min(1, k.orbT / 0.5);
      orb.current.visible = k.orbT < 0.5;
      orb.current.position.set(
        THREE.MathUtils.lerp(playerPos.x, pos[0], t) - pos[0],
        THREE.MathUtils.lerp(playerPos.y + 1.3, pos[1] + 3, t) + Math.sin(t * Math.PI) * 1.5 - pos[1],
        THREE.MathUtils.lerp(playerPos.z, pos[2], t) - pos[2],
      );
      if (k.orbT >= 0.5 && k.orbT - dt < 0.5) anim.current = s.guardian.hp <= 0 ? "Death_A" : "Hit_A";
    }
    // Gelombang kejut Penjaga menyapu ke arah pemain.
    if (wave.current) {
      k.waveT += dt;
      wave.current.visible = k.waveT < 0.8;
      const r = 1 + k.waveT * 14;
      wave.current.scale.set(r, r, 1);
      (wave.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 - k.waveT * 0.75);
    }
    if (!defeated && k.orbT > 1.4 && k.waveT > 1.4 && anim.current !== "Unarmed_Idle" && anim.current !== "Death_A") anim.current = "Unarmed_Idle";
    if (defeated && body.current) body.current.position.y = THREE.MathUtils.damp(body.current.position.y, -0.6, 0.6, dt);
  });

  return (
    <group position={pos}>
      <group ref={body}>
        <Character id="barbarian" anim={anim} scale={2.6} tint="#A8A090" />
      </group>
      {!defeated && (
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.3, 2.6, 1.3]} position={[0, 2.6, 0]} />
        </RigidBody>
      )}
      {/* Altar batu di belakang Penjaga */}
      <mesh position={[0, 1, -4]} material={stone}>
        <boxGeometry args={[6, 2, 2]} />
      </mesh>
      <mesh position={[0, 2.1, -4]} material={gold}>
        <boxGeometry args={[6.2, 0.2, 2.2]} />
      </mesh>
      <mesh ref={orb} visible={false}>
        <sphereGeometry args={[0.35, 12, 10]} />
        <meshBasicMaterial color="#FFE28A" />
      </mesh>
      <mesh ref={wave} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]} visible={false}>
        <ringGeometry args={[0.9, 1, 40]} />
        <meshBasicMaterial color="#C0392B" transparent opacity={0.6} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <Label position={[0, 6.4, 0]} tone={defeated ? "redup" : "emas"}>
        {defeated ? "Penjaga Candi memberi jalan" : "Penjaga Candi"}
      </Label>
    </group>
  );
}

// ---------- Portal alun-alun ----------

export function Portals({ world }: { world: World }) {
  const completed = useGameStore((s) => s.profile.completed);
  const discs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((_, dt) => discs.current.forEach((d) => d && (d.rotation.z += dt * 1.2)));
  return (
    <>
      {world.portals.map((p, i) => {
        const open = p.worldId !== null;
        const done = p.worldId !== null && completed.includes(p.worldId);
        return (
          <group key={p.id} position={p.pos} rotation={[0, Math.atan2(-p.pos[0], -p.pos[2]) + Math.PI, 0]}>
            <mesh position={[0, 2, 0]} material={open ? gold : stone}>
              <torusGeometry args={[1.7, 0.25, 8, 28]} />
            </mesh>
            <mesh
              ref={(m) => {
                discs.current[i] = m;
              }}
              position={[0, 2, 0]}
            >
              <circleGeometry args={[1.5, 6]} />
              <meshBasicMaterial color={open ? "#6FD3F5" : "#6B6B6B"} transparent opacity={open ? 0.7 : 0.35} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 0.15, 0]} material={stone}>
              <cylinderGeometry args={[2, 2.2, 0.3, 8]} />
            </mesh>
            <Label position={[0, 4.3, 0]} tone={open ? "emas" : "redup"}>
              {p.nama}
              <small>{done ? "Selesai" : open ? "Terbuka" : "Terkunci"}</small>
            </Label>
          </group>
        );
      })}
    </>
  );
}
