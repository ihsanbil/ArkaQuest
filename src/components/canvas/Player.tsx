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
import { useFrame } from "@react-three/fiber";
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from "@react-three/rapier";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { suara } from "@/lib/audio";
import { efek, gerakDikurangi } from "@/lib/efek";
import { posisiPemain } from "@/lib/posisi";
import { BRIDGE, CANDI, PATHS, regionAt, type World } from "@/lib/world/worlds";
import { useGameStore } from "@/store/useGameStore";
import { Character, type AnimName } from "./Character";

const RUN_SPEED = 6.5;
const SPRINT_SPEED = 10;
const JUMP_SPEED = 10;
const GRAVITY = 28;
const FALL_GRAVITY = 1.5; // jatuh lebih cepat daripada naik: lompatan terasa mantap
const JUMP_CUT = 0.45; // tombol lompat dilepas cepat → lompatan pendek
const ACCEL_GROUND = 45;
const DECEL_GROUND = 38;
const ACCEL_AIR = 14;
const FOV_BASE = 50; // sempit = kesan miniatur diorama
const FOV_SPRINT = 57;
const MAX_FALL = 30;
const COYOTE_S = 0.12; // masih boleh lompat sesaat setelah meninggalkan tepi
const JUMP_BUFFER_S = 0.12; // tombol lompat sedikit sebelum mendarat tetap dihitung
const CAPSULE_RADIUS = 0.35;
const CAPSULE_HALF = 0.525;

/** Kamera orbit: diubah oleh seret mouse/jari (CameraDrag), dibaca di sini. */
export const orbit = { yaw: 0, pitch: 0.6, distance: 9.5 }; // miring dari atas, seperti melihat diorama di meja
/** Posisi pemain terakhir, untuk efek visual komponen lain (dibaca di useFrame). */
export const playerPos = new THREE.Vector3();

const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const _want = new THREE.Vector3();

type Keys = { forward: boolean; back: boolean; left: boolean; right: boolean; jump: boolean; sprint: boolean };

/** Guncangan kamera (trauma 0..1, meluruh); diisi dari bus efek. */
const getar = { trauma: 0 };
const KEKUATAN_GETAR: Partial<Record<string, number>> = { kena: 0.55, salah: 0.25, monsterKalah: 0.3, prasasti: 0.2, finis: 0.35 };

export function Player({ world }: { world: World }) {
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const visual = useRef<THREE.Group>(null);
  const anim = useRef<AnimName>("Unarmed_Idle");
  const character = useGameStore((s) => s.character);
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
    yawRate: 0,
    lean: 0,
    squash: 1,
    peakFall: 0,
    jumpCut: false,
    vel: new THREE.Vector3(),
    camAhead: new THREE.Vector3(),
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
    orbit.pitch = 0.6;
    orbit.distance = 9.5;
    const lepas = efek.dengar((e) => {
      const k = KEKUATAN_GETAR[e.jenis];
      if (k && !gerakDikurangi()) getar.trauma = Math.min(1, getar.trauma + k);
    });
    const fx = useGameStore.getState().fx;
    st.current.seen = { ...st.current.seen, attack: fx.attack, guardianAttack: fx.guardianAttack, cheer: fx.cheer, kena: fx.kena };
    return () => {
      lepas();
      physics.removeCharacterController(c);
      controller.current = null;
    };
  }, [physics]);

  useFrame((state, rawDt) => {
    const camera = state.camera;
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
    const sprint = keys.sprint || Math.hypot(s.input.x, s.input.y) > 0.95; // joystick ditarik penuh = lari kencang
    const speed = sprint ? SPRINT_SPEED : RUN_SPEED;
    _want.set((ix * cos - iy * sin) * speed, 0, (-ix * sin - iy * cos) * speed);
    // Percepatan & perlambatan: tidak langsung penuh, tidak langsung berhenti.
    const wantLen = _want.length();
    const rate = !p.grounded ? ACCEL_AIR : wantLen > 0.01 ? ACCEL_GROUND : DECEL_GROUND;
    const dv = _want.sub(p.vel);
    const step = rate * dt;
    if (dv.length() > step) dv.setLength(step);
    p.vel.add(dv);
    _move.copy(p.vel);

    const jumpPressed = !locked && (s.input.jump || keys.jump);
    if (jumpPressed && !p.jumpHeld) p.jumpBuffer = JUMP_BUFFER_S;
    p.jumpHeld = jumpPressed;
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    p.sinceGrounded = p.grounded ? 0 : p.sinceGrounded + dt;
    if (p.jumpBuffer > 0 && p.sinceGrounded < COYOTE_S && p.vy <= 0.1) {
      p.vy = JUMP_SPEED;
      p.jumpBuffer = 0;
      p.sinceGrounded = COYOTE_S;
      p.jumpCut = false;
      p.squash = 1.18; // meregang saat melompat
      suara.lompat();
    }
    if (!jumpPressed && p.vy > 0 && !p.jumpCut) {
      p.vy *= JUMP_CUT;
      p.jumpCut = true;
    }
    p.vy = Math.max(p.vy - GRAVITY * (p.vy < 0 ? FALL_GRAVITY : 1) * dt, -MAX_FALL);
    if (!p.grounded) p.peakFall = Math.max(p.peakFall, -p.vy);

    // --- 3. Gerak terkoreksi ---
    c.computeColliderMovement(col, { x: _move.x * dt, y: p.vy * dt, z: _move.z * dt });
    const m = c.computedMovement();
    const wasGrounded = p.grounded;
    p.grounded = c.computedGrounded();
    if (p.grounded && !wasGrounded) {
      // Mendarat: tekan sedikit, debu, dan guncang kecil kalau jatuhnya keras.
      const keras = Math.min(1, p.peakFall / 22);
      if (p.peakFall > 7) {
        p.squash = 1 - 0.28 * keras;
        if (now >= p.oneShotUntil) {
          anim.current = "Jump_Land";
          p.oneShotUntil = now + 0.22;
        }
        efek.kirim({ jenis: "mendarat" });
        if (!gerakDikurangi()) getar.trauma = Math.min(1, getar.trauma + 0.25 * keras);
      }
      p.peakFall = 0;
    }
    if (p.grounded && p.vy < 0) p.vy = 0;
    if (!p.grounded && p.vy > 0 && m.y < p.vy * dt * 0.5) p.vy = 0; // kepala membentur sesuatu
    const pos = rb.translation();
    const x = pos.x + m.x;
    const y = pos.y + m.y;
    const z = pos.z + m.z;
    rb.setNextKinematicTranslation({ x, y, z });
    // Dinding menahan gerak: kecepatan ikut terpotong supaya tidak "menempel".
    if (dt > 0) {
      p.vel.x = m.x / dt;
      p.vel.z = m.z / dt;
    }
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
    const hSpeed = Math.hypot(p.vel.x, p.vel.z);
    const moving = hSpeed > 0.6;
    const prevYaw = p.yaw;
    if (wantLen > 0.01) p.yaw = Math.atan2(ix * cos - iy * sin, -ix * sin - iy * cos);
    let dYaw = p.yaw - prevYaw;
    dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    p.yawRate += (dYaw / Math.max(dt, 1e-3) - p.yawRate) * Math.min(1, dt * 10);
    if (s.guardian.active) {
      p.yaw = Math.PI; // menghadap Penjaga (-Z)
      orbit.yaw += (0 - orbit.yaw) * Math.min(1, dt * 3);
    }
    const v = visual.current;
    if (v) {
      let diff = p.yaw - v.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      v.rotation.y += diff * Math.min(1, dt * 14);
      // Condong ke arah belokan, sedikit menunduk saat lari kencang.
      const leanTarget = p.grounded ? THREE.MathUtils.clamp(-p.yawRate * 0.045 * (hSpeed / SPRINT_SPEED), -0.28, 0.28) : 0;
      p.lean += (leanTarget - p.lean) * Math.min(1, dt * 8);
      v.rotation.z = p.lean;
      v.rotation.x = THREE.MathUtils.lerp(v.rotation.x, p.grounded ? (hSpeed / SPRINT_SPEED) * 0.12 : 0, Math.min(1, dt * 8));
      // Squash & stretch: pegas kembali ke 1.
      p.squash += (1 - p.squash) * Math.min(1, dt * 12);
      v.scale.set(1 / Math.sqrt(p.squash), p.squash, 1 / Math.sqrt(p.squash));
    }
    if (now >= p.oneShotUntil) {
      if (!p.grounded) anim.current = p.vy > 0 ? "Jump_Start" : "Jump_Idle";
      else if (hSpeed > 3.2) anim.current = "Running_A";
      else if (moving) anim.current = "Walking_A";
      else anim.current = "Unarmed_Idle";
    }

    // Kamera: sedikit mendahului arah lari, FOV melebar saat sprint, guncang dari bus efek.
    p.camAhead.lerp(_lookAt.set(p.vel.x * 0.18, 0, p.vel.z * 0.18), 1 - Math.exp(-3 * dt));
    const horiz = orbit.distance * Math.cos(orbit.pitch);
    _camTarget.set(
      x + p.camAhead.x + Math.sin(orbit.yaw) * horiz,
      y + 1.4 + orbit.distance * Math.sin(orbit.pitch),
      z + p.camAhead.z + Math.cos(orbit.yaw) * horiz,
    );
    camera.position.lerp(_camTarget, 1 - Math.exp(-8 * dt));
    _lookAt.set(x + p.camAhead.x, y + 1.3, z + p.camAhead.z);
    if (getar.trauma > 0) {
      const g = getar.trauma * getar.trauma * 0.35;
      const t = now * 37;
      camera.position.x += Math.sin(t) * g;
      camera.position.y += Math.sin(t * 1.3 + 1) * g;
      _lookAt.x += Math.sin(t * 0.9 + 2) * g * 0.5;
      getar.trauma = Math.max(0, getar.trauma - dt * 1.6);
    }
    camera.lookAt(_lookAt);
    if ("fov" in camera) {
      const pc = camera as THREE.PerspectiveCamera;
      const fovTarget = sprint && hSpeed > RUN_SPEED + 0.5 && !gerakDikurangi() ? FOV_SPRINT : FOV_BASE;
      if (Math.abs(pc.fov - fovTarget) > 0.05) {
        pc.fov += (fovTarget - pc.fov) * Math.min(1, dt * 5);
        pc.updateProjectionMatrix();
      }
    }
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
