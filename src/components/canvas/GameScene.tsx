"use client";

// Kanvas 3D utama. Dimuat dengan dynamic(..., { ssr: false }) agar three.js
// tidak ikut di bundle halaman lain. Satu kanvas untuk semua dunia; saat
// pindah dunia, <Physics> diberi key baru sehingga isinya dibangun ulang.

import { AdaptiveDpr, KeyboardControls, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { Suspense, useEffect } from "react";
import { CANDI, PENJAGA_PULAU, WORLDS } from "@/lib/world/worlds";
import { useGameStore } from "@/store/useGameStore";
import { Lighting, Sky, Water } from "./Environment";
import { Coins, Guardian, KnowledgeBridge, Npc, PathFork, Portals, UnlockGate } from "./Interactives";
import { Efek3D } from "./Efek3D";
import { Player, orbit } from "./Player";
import { MonsterKiriman, MonsterLiarSet } from "./Monsters";
import { BentengDekor, KotaDekor, PrasastiSet } from "./PulauProps";
import { TemanSet } from "./Teman";
import { Terrain } from "./Terrain";

const KEY_MAP = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "back", keys: ["ArrowDown", "KeyS"] },
  { name: "left", keys: ["ArrowLeft", "KeyA"] },
  { name: "right", keys: ["ArrowRight", "KeyD"] },
  { name: "jump", keys: ["Space"] },
  { name: "sprint", keys: ["ShiftLeft", "ShiftRight"] },
];

export default function GameScene({ onReady }: { onReady?: () => void }) {
  const quality = useGameStore((s) => s.quality);
  const worldId = useGameStore((s) => s.world);

  return (
    <KeyboardControls map={KEY_MAP}>
      <Canvas
        shadows={quality === "high" ? "soft" : false}
        dpr={quality === "low" ? [1, 1.25] : [1, 2]}
        gl={{ antialias: quality !== "low", powerPreference: "high-performance", stencil: false }}
        camera={{ fov: 50, near: 0.1, far: 260, position: [0, 7, 14] }}
        onCreated={() => onReady?.()}
      >
        <PerformanceMonitor
          onDecline={() => useGameStore.setState({ quality: "low" })}
          onIncline={() => useGameStore.setState((s) => ({ quality: s.quality === "low" ? "mid" : s.quality }))}
        />
        <AdaptiveDpr pixelated />
        <CameraDrag />
        <Lighting quality={quality} />
        <Sky />
        <Water y={WORLDS[worldId].waterY ?? -10} />
        <Suspense fallback={null}>
          <Physics key={worldId} gravity={[0, 0, 0]}>
            <WorldContent />
          </Physics>
        </Suspense>
      </Canvas>
      {quality !== "low" && <div className="miniatur" aria-hidden="true" />}
    </KeyboardControls>
  );
}

function WorldContent() {
  const worldId = useGameStore((s) => s.world);
  const world = WORLDS[worldId];
  const talkedSekar = useGameStore((s) => s.talkedSekar);
  const talkedKiArka = useGameStore((s) => s.talkedSekar || s.solved > 0);
  const gate1Open = useGameStore((s) => s.gate1Open);
  const gate2Open = useGameStore((s) => s.gate2Open);
  const firstVisit = useGameStore((s) => s.profile.completed.length === 0);
  const candiOpen = useGameStore((s) => s.candiOpen);

  return (
    <>
      <Terrain world={world} />
      <Coins world={world} />
      <Player world={world} />
      <Efek3D />
      {worldId === "alun-alun" ? (
        <>
          <Portals world={world} />
          <Npc id="kiArka" name="Ki Arka" character="mage" pos={[3, 0, 0]} faceYaw={-0.6} highlight={firstVisit} />
        </>
      ) : worldId === "pulau-arka" ? (
        <>
          <Npc id="kiArka" name="Ki Arka" character="mage" pos={[4, 0, -2]} faceYaw={-0.6} highlight={!talkedKiArka} />
          <PrasastiSet list={world.prasasti ?? []} />
          <KotaDekor />
          <BentengDekor />
          <UnlockGate z={CANDI.gateZ} y={CANDI.top} name="Gerbang Puncak Candi" open={candiOpen} />
          <Guardian pos={PENJAGA_PULAU} />
          <MonsterLiarSet />
          <MonsterKiriman />
          <TemanSet />
        </>
      ) : (
        <>
          <Npc id="nyiSekar" name="Nyi Sekar" character="rogue-hooded" pos={[3, 0, -3]} faceYaw={-0.5} highlight={!talkedSekar} />
          <UnlockGate z={-22} name="Gerbang Keberanian" open={gate1Open} />
          <PathFork />
          <KnowledgeBridge />
          <UnlockGate z={-104} name="Gerbang Kejujuran" open={gate2Open} />
          <Guardian />
        </>
      )}
    </>
  );
}

/** Seret mouse/jari di kanvas untuk memutar kamera, roda mouse untuk zoom. */
function CameraDrag() {
  const el = useThree((s) => s.gl.domElement);
  useEffect(() => {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      orbit.yaw -= (e.clientX - lastX) * 0.006;
      orbit.pitch = Math.min(1.1, Math.max(0.08, orbit.pitch + (e.clientY - lastY) * 0.004));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const up = () => {
      dragging = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      orbit.distance = Math.min(15, Math.max(5, orbit.distance + e.deltaY * 0.01));
    };
    const noMenu = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", noMenu);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", noMenu);
    };
  }, [el]);
  return null;
}
