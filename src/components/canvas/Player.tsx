"use client";

// Pemain lokal: Rapier KinematicCharacterController + kamera orang ketiga.
//
// Alur tiap frame (useFrame):
//   1. Baca input & event dari store (getState, tanpa re-render).
//   2. Hitung kecepatan: gerak horizontal, gravitasi, lompat, pantulan (knockback).
//   3. Controller mengoreksi gerak agar tidak menembus lantai/dinding gapura.
//   4. Cek pemicu berbasis posisi: gapura, jatuh, garis finis.
//   5. Pilih animasi & gerakkan kamera.

import { useKeyboardControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from "@react-three/rapier";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Level } from "@/lib/level/jalanParaPahlawan";
import { suara } from "@/lib/audio";
import { useGameStore } from "@/store/useGameStore";
import { Character, type AnimName } from "./Character";

// --- Konstanta fisika (acuan ukuran rintangan di level) ---
const RUN_SPEED = 6; // m/s
const BOOST_FACTOR = 1.3; // +30 % setelah jawaban benar
const JUMP_SPEED = 9; // m/s
const GRAVITY = 24; // m/s²
const MAX_FALL = 30;
const COYOTE_S = 0.12; // masih boleh lompat sesaat setelah meninggalkan tepi
const JUMP_BUFFER_S = 0.1; // tombol lompat yang ditekan sedikit sebelum mendarat tetap dihitung
const CAPSULE_RADIUS = 0.35;
const CAPSULE_HALF = 0.525; // setengah tinggi bagian silinder → total ±1,75 m
const GATE_TRIGGER_DEPTH = 1.3; // jarak di depan gapura yang memicu soal

// Objek sementara dipakai ulang (hindari alokasi per frame).
const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const CAMERA_OFFSET = new THREE.Vector3(0, 4.2, 7.5);

type Keys = { forward: boolean; back: boolean; left: boolean; right: boolean; jump: boolean };

export function Player({ level }: { level: Level }) {
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const visual = useRef<THREE.Group>(null);
  const anim = useRef<AnimName>("Unarmed_Idle");
  const character = useGameStore((s) => s.character);
  const { world } = useRapier();
  const [, getKeys] = useKeyboardControls<keyof Keys>();

  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const st = useRef({
    vy: 0,
    knock: new THREE.Vector3(),
    grounded: false,
    sinceGrounded: 0,
    jumpBuffer: 0,
    jumpHeld: false,
    yaw: Math.PI, // menghadap -Z (arah maju)
    oneShotUntil: 0,
    landedAt: 0,
    seen: { knock: 0, respawn: 0, cheer: 0 },
    finishing: false,
  });

  useEffect(() => {
    const c = world.createCharacterController(0.02);
    c.enableAutostep(0.45, 0.25, false); // naik anak tangga ≤ 45 cm tanpa lompat
    c.enableSnapToGround(0.3);
    c.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    c.setApplyImpulsesToDynamicBodies(false);
    controller.current = c;
    const s = useGameStore.getState();
    st.current.seen = { knock: s.knockbackSeq, respawn: s.respawnSeq, cheer: s.cheerSeq };
    return () => {
      world.removeCharacterController(c);
      controller.current = null;
    };
  }, [world]);

  useFrame((state, rawDt) => {
    const rb = body.current;
    const col = collider.current;
    const c = controller.current;
    if (!rb || !col || !c) return;
    const dt = Math.min(rawDt, 1 / 30);
    const s = useGameStore.getState();
    const p = st.current;
    const now = performance.now() / 1000;

    // --- 1. Event dari store ---
    if (s.respawnSeq !== p.seen.respawn) {
      p.seen.respawn = s.respawnSeq;
      const cp = level.checkpoints[Math.min(s.gatesSolved, level.checkpoints.length - 1)];
      rb.setTranslation({ x: cp[0], y: cp[1] + 0.2, z: cp[2] }, true);
      p.vy = 0;
      p.knock.set(0, 0, 0);
      p.yaw = Math.PI;
      return;
    }
    if (s.knockbackSeq !== p.seen.knock) {
      p.seen.knock = s.knockbackSeq;
      p.knock.set(0, 0, 7.5); // terpental mundur (+Z)
      p.vy = 6;
      anim.current = "Hit_A";
      p.oneShotUntil = now + 0.7;
    }
    if (s.cheerSeq !== p.seen.cheer) {
      p.seen.cheer = s.cheerSeq;
      anim.current = "Cheer";
      p.oneShotUntil = now + (s.phase === "finished" ? 99 : 1.2);
    }

    // --- 2. Kecepatan ---
    const canMove = s.phase === "playing" && now >= p.oneShotUntil - 0.5;
    const keys = getKeys();
    let ix = s.input.x + (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let iy = s.input.y + (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    if (!canMove) {
      ix = 0;
      iy = 0;
    }
    const speed = RUN_SPEED * (Date.now() < s.boostUntil ? BOOST_FACTOR : 1);
    // Kamera selalu di belakang (arah maju = -Z), jadi input "atas" = -Z.
    _move.set(ix * speed, 0, -iy * speed);

    // Lompat dengan coyote time + jump buffer.
    const jumpPressed = canMove && (s.input.jump || keys.jump);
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
    p.knock.multiplyScalar(Math.exp(-4 * dt)); // pantulan meluruh cepat

    // --- 3. Gerak terkoreksi oleh character controller ---
    const desired = {
      x: (_move.x + p.knock.x) * dt,
      y: p.vy * dt,
      z: (_move.z + p.knock.z) * dt,
    };
    c.computeColliderMovement(col, desired);
    const m = c.computedMovement();
    const wasGrounded = p.grounded;
    p.grounded = c.computedGrounded();
    if (p.grounded && p.vy < 0) p.vy = 0;
    if (!p.grounded && p.vy > 0 && m.y < desired.y * 0.5) p.vy = 0; // kepala membentur sesuatu
    const pos = rb.translation();
    const next = { x: pos.x + m.x, y: pos.y + m.y, z: pos.z + m.z };
    rb.setNextKinematicTranslation(next);

    // --- 4. Pemicu berbasis posisi ---
    if (s.phase === "playing") {
      const gate = level.gates[s.gatesSolved];
      if (gate && Math.abs(next.x) < 2.6 && next.z > gate.z && next.z < gate.z + GATE_TRIGGER_DEPTH && Date.now() >= s.cooldownUntil) {
        anim.current = "Interact";
        p.oneShotUntil = now + 0.5;
        void s.triggerGate(gate.index);
      }
      if (next.y < level.killY) s.fellOff();
      if (!p.finishing && s.gatesSolved >= s.gateCount && next.z < level.finish.z) {
        p.finishing = true;
        void s.finish().finally(() => {
          p.finishing = false;
        });
      }
    }

    // --- 5. Animasi, arah hadap, kamera ---
    const moving = Math.hypot(_move.x, _move.z) > 0.1;
    if (moving) p.yaw = Math.atan2(_move.x, _move.z);
    if (visual.current) {
      const cur = visual.current.rotation.y;
      let diff = p.yaw - cur;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      visual.current.rotation.y = cur + diff * Math.min(1, dt * 12);
    }
    if (!wasGrounded && p.grounded) p.landedAt = now;
    if (now >= p.oneShotUntil) {
      if (!p.grounded) anim.current = p.vy > 0 ? "Jump_Start" : "Jump_Idle";
      else if (now - p.landedAt < 0.15 && !moving) anim.current = "Jump_Land";
      else if (moving) anim.current = "Running_A";
      else anim.current = "Unarmed_Idle";
    }

    const cam = state.camera;
    _camTarget.set(next.x * 0.6, next.y, next.z).add(CAMERA_OFFSET);
    cam.position.lerp(_camTarget, 1 - Math.exp(-6 * dt));
    _lookAt.set(next.x * 0.8, next.y + 1.2, next.z - 4);
    cam.lookAt(_lookAt);
  });

  const start = level.checkpoints[0];
  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={start} enabledRotations={[false, false, false]}>
      <CapsuleCollider ref={collider} args={[CAPSULE_HALF, CAPSULE_RADIUS]} position={[0, CAPSULE_HALF + CAPSULE_RADIUS, 0]} />
      <group ref={visual} rotation={[0, Math.PI, 0]}>
        <Character id={character} anim={anim} />
      </group>
      <BlobShadow />
    </RigidBody>
  );
}

/** Bayangan bulat murah di bawah kaki (pengganti shadow map di mobile). */
function BlobShadow() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} renderOrder={1}>
      <circleGeometry args={[0.55, 24]} />
      <meshBasicMaterial color="#2C1A11" transparent opacity={0.35} depthWrite={false} />
    </mesh>
  );
}
