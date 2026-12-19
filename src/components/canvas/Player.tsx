"use client";

// Pemain lokal: Rapier KinematicCharacterController + kamera orang ketiga.
//
// Alur tiap frame (useFrame):
//   1. Event dari store (respawn, efek serangan).
//   2. Input (keyboard / joystick) → arah gerak relatif terhadap kamera.
//   3. Controller mengoreksi gerak agar tidak menembus tanah & dinding.
//   4. Cek posisi: interaksi terdekat, portal, koin, pijakan, checkpoint, jatuh.
//   5. Animasi, arah hadap, dan kamera.
// Semua pemicu memakai cek posisi biasa (bukan sensor fisika): mudah dijelaskan.

import { useKeyboardControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from "@react-three/rapier";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { suara } from "@/lib/audio";
import { posisiPemain } from "@/lib/posisi";
import { BRIDGE, CANDI, PATHS, regionAt, type World } from "@/lib/world/worlds";
import { useGameStore } from "@/store/useGameStore";
import { Character, type AnimName } from "./Character";

const RUN_SPEED = 6;
const JUMP_SPEED = 9;
const GRAVITY = 24;
const MAX_FALL = 30;
const COYOTE_S = 0.12; // masih boleh lompat sesaat setelah meninggalkan tepi
const JUMP_BUFFER_S = 0.12; // tombol lompat sedikit sebelum mendarat tetap dihitung
const CAPSULE_RADIUS = 0.35;
const CAPSULE_HALF = 0.525;

/** Kamera orbit: diubah oleh seret mouse/jari (CameraDrag), dibaca di sini. */
export const orbit = { yaw: 0, pitch: 0.38, distance: 7 };
/** Posisi pemain terakhir, untuk efek visual komponen lain (dibaca di useFrame). */
export const playerPos = new THREE.Vector3();

const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

type Keys = { forward: boolean; back: boolean; left: boolean; right: boolean; jump: boolean };

export function Player({ world }: { world: World }) {
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const visual = useRef<THREE.Group>(null);
  const anim = useRef<AnimName>("Unarmed_Idle");
  const character = useGameStore((s) => s.character);
  const camera = useThree((s) => s.camera);
  const { world: physics } = useRapier();
  const [, getKeys] = useKeyboardControls<keyof Keys>();
  const controller = useRef<ReturnType<typeof physics.createCharacterController> | null>(null);

  const st = useRef({
    vy: 0,
    grounded: false,
    sinceGrounded: 0,
    jumpBuffer: 0,
    jumpHeld: false,
    yaw: Math.PI,
    oneShotUntil: 0,
    seen: { respawn: useGameStore.getState().respawnSeq, attack: 0, guardianAttack: 0, cheer: 0, kena: 0 },
    lastCheckpoint: "",
    portalWarned: "",
  });

  useEffect(() => {
    const c = physics.createCharacterController(0.02);
    c.enableAutostep(0.45, 0.25, false);
    c.enableSnapToGround(0.3);
    c.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    c.setApplyImpulsesToDynamicBodies(false);
    controller.current = c;
    orbit.yaw = 0;
    const fx = useGameStore.getState().fx;
    st.current.seen = { ...st.current.seen, attack: fx.attack, guardianAttack: fx.guardianAttack, cheer: fx.cheer, kena: fx.kena };
    return () => {
      physics.removeCharacterController(c);
      controller.current = null;
    };
  }, [physics]);

  useFrame((_, rawDt) => {
    const rb = body.current;
    const col = collider.current;
    const c = controller.current;
    if (!rb || !col || !c) return;
    const dt = Math.min(rawDt, 1 / 30);
    const s = useGameStore.getState();
    const p = st.current;
    const now = performance.now() / 1000;

    // --- 1. Event ---
    if (s.respawnSeq !== p.seen.respawn) {
      p.seen.respawn = s.respawnSeq;
      const [x, y, z] = s.checkpoint;
      rb.setTranslation({ x, y: y + 0.3, z }, true);
      p.vy = 0;
      return;
    }
    if (s.fx.attack !== p.seen.attack) {
      p.seen.attack = s.fx.attack;
      anim.current = "Interact";
      p.oneShotUntil = now + 0.9;
    }
    if (s.fx.guardianAttack !== p.seen.guardianAttack) {
      p.seen.guardianAttack = s.fx.guardianAttack;
      anim.current = "Hit_A";
      p.oneShotUntil = now + 0.8;
    }
    if (s.fx.kena !== p.seen.kena) {
      p.seen.kena = s.fx.kena; // kalah duel / terkena monster teman
      anim.current = "Hit_A";
      p.oneShotUntil = now + 0.8;
    }
    if (s.fx.cheer !== p.seen.cheer) {
      p.seen.cheer = s.fx.cheer;
      anim.current = "Cheer";
      p.oneShotUntil = now + 1.6;
    }

    // --- 2. Input relatif kamera ---
    const locked = s.phase !== "playing" || !!s.dialog || !!s.quiz || !!s.duel || !!s.serangan || s.guardian.active;
    const keys = getKeys();
    let ix = s.input.x + (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let iy = s.input.y + (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    if (locked || now < p.oneShotUntil - 0.3) ix = iy = 0;
    // Arah maju = menjauhi kamera. yaw 0 → kamera di +Z, maju ke -Z.
    const sin = Math.sin(orbit.yaw);
    const cos = Math.cos(orbit.yaw);
    _move.set((ix * cos - iy * sin) * RUN_SPEED, 0, (-ix * sin - iy * cos) * RUN_SPEED);

    const jumpPressed = !locked && (s.input.jump || keys.jump);
    if (jumpPressed && !p.jumpHeld) p.jumpBuffer = JUMP_BUFFER_S;
    p.jumpHeld = jumpPressed;
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    p.sinceGrounded = p.grounded ? 0 : p.sinceGrounded + dt;
    if (p.jumpBuffer > 0 && p.sinceGrounded < COYOTE_S && p.vy <= 0.1) {
      p.vy = JUMP_SPEED;
      p.jumpBuffer = 0;
      p.sinceGrounded = COYOTE_S;
      suara.lompat();
    }
    p.vy = Math.max(p.vy - GRAVITY * dt, -MAX_FALL);

    // --- 3. Gerak terkoreksi ---
    c.computeColliderMovement(col, { x: _move.x * dt, y: p.vy * dt, z: _move.z * dt });
    const m = c.computedMovement();
    p.grounded = c.computedGrounded();
    if (p.grounded && p.vy < 0) p.vy = 0;
    if (!p.grounded && p.vy > 0 && m.y < p.vy * dt * 0.5) p.vy = 0; // kepala membentur sesuatu
    const pos = rb.translation();
    const x = pos.x + m.x;
    const y = pos.y + m.y;
    const z = pos.z + m.z;
    rb.setNextKinematicTranslation({ x, y, z });
    playerPos.set(x, y, z);
    posisiPemain.x = x;
    posisiPemain.y = y;
    posisiPemain.z = z;
    posisiPemain.yaw = p.yaw;

    // --- 4. Cek posisi ---
    if (s.phase === "playing") {
      // Titik interaksi terdekat (NPC, prasasti, Penjaga).
      let near: string | null = null;
      let best = Infinity;
      for (const it of world.interactables) {
        const d = Math.hypot(x - it.pos[0], z - it.pos[2]);
        if (d < it.radius && d < best) {
          best = d;
          near = it.id;
        }
      }
      s.setNear(near);

      for (const portal of world.portals) {
        const d = Math.hypot(x - portal.pos[0], z - portal.pos[2]);
        if (d < 1.4) {
          if (portal.worldId) {
            if (p.portalWarned === portal.id) continue; // sudah diberi tahu; tunggu menjauh
            p.portalWarned = portal.id;
            return s.masukPortal(portal.worldId);
          }
          if (p.portalWarned !== portal.id) {
            p.portalWarned = portal.id;
            s.showToast(`${portal.nama} masih tertutup. Wilayah ini sedang disiapkan.`);
          }
        } else if (p.portalWarned === portal.id && d > 3) p.portalWarned = "";
      }

      for (const coin of world.coins) {
        if (Math.abs(x - coin.pos[0]) < 1 && Math.abs(z - coin.pos[2]) < 1 && Math.abs(y + 1 - coin.pos[1]) < 1.6) s.collectCoin(coin.id);
      }

      if (world.id === "lembah-pahlawan") {
        s.setZone(z < -38 && z > -70 ? "simpang" : z < -76 && z > -95 && s.bridgeRow < BRIDGE.rows.length ? "jembatan" : null);

        if (p.grounded && z < PATHS.fragileFrom && z > PATHS.fragileTo) {
          PATHS.xs.forEach((px, i) => Math.abs(x - px) < PATHS.width / 2 && s.stepPath(i));
        }
        if (p.grounded) {
          BRIDGE.rows.forEach((rz, r) =>
            BRIDGE.xs.forEach((bx, col) => {
              if (Math.abs(z - rz) < BRIDGE.size / 2 && Math.abs(x - bx) < BRIDGE.size / 2) s.stepBridge(r, col);
            }),
          );
        }
        // Checkpoint maju sesuai progres; tidak pernah mundur.
        const cp = z < -113 ? "pelataran" : z < -76 && s.pathSolved ? "jembatan" : z < -34 && s.gate1Open ? "simpang" : "";
        const order = ["", "simpang", "jembatan", "seberang", "pelataran"];
        if (cp && order.indexOf(cp) > order.indexOf(p.lastCheckpoint)) {
          p.lastCheckpoint = cp;
          s.reachCheckpoint(cp);
        }
      }

      if (world.id === "pulau-arka") {
        s.setRegion(regionAt(x, z));
        // Sudah melewati gerbang Puncak Candi: jatuh dari dataran kembali ke depan Penjaga.
        if (z < CANDI.gateZ - 2 && y > CANDI.top - 0.5 && p.lastCheckpoint !== "candi") {
          p.lastCheckpoint = "candi";
          s.reachCheckpoint("candi");
        }
      }

      if (y < world.killY) s.fellOff();
    }

    // --- 5. Animasi, hadap, kamera ---
    const moving = Math.hypot(_move.x, _move.z) > 0.1;
    if (moving) p.yaw = Math.atan2(_move.x, _move.z);
    if (s.guardian.active) {
      p.yaw = Math.PI; // menghadap Penjaga (-Z)
      orbit.yaw += (0 - orbit.yaw) * Math.min(1, dt * 3);
    }
    if (visual.current) {
      let diff = p.yaw - visual.current.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      visual.current.rotation.y += diff * Math.min(1, dt * 12);
    }
    if (now >= p.oneShotUntil) {
      if (!p.grounded) anim.current = p.vy > 0 ? "Jump_Start" : "Jump_Idle";
      else if (moving) anim.current = "Running_A";
      else anim.current = "Unarmed_Idle";
    }

    const horiz = orbit.distance * Math.cos(orbit.pitch);
    _camTarget.set(x + Math.sin(orbit.yaw) * horiz, y + 1.4 + orbit.distance * Math.sin(orbit.pitch), z + Math.cos(orbit.yaw) * horiz);
    camera.position.lerp(_camTarget, 1 - Math.exp(-10 * dt));
    _lookAt.set(x, y + 1.4, z);
    camera.lookAt(_lookAt);
  });

  const [sx, sy, sz] = world.spawn;
  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[sx, sy + 0.1, sz]} enabledRotations={[false, false, false]}>
      <CapsuleCollider ref={collider} args={[CAPSULE_HALF, CAPSULE_RADIUS]} position={[0, CAPSULE_HALF + CAPSULE_RADIUS, 0]} />
      <group ref={visual} rotation={[0, Math.PI, 0]}>
        <Character id={character} anim={anim} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} renderOrder={1}>
        <circleGeometry args={[0.5, 20]} />
        <meshBasicMaterial color="#1E3A1E" transparent opacity={0.3} depthWrite={false} />
      </mesh>
    </RigidBody>
  );
}
