"use client";

// Kanvas 3D utama. Dimuat dengan dynamic(..., { ssr: false }) agar three.js
// tidak ikut di bundle halaman lain.

import { AdaptiveDpr, KeyboardControls, PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { Suspense, useMemo } from "react";
import { buildLevel } from "@/lib/level/jalanParaPahlawan";
import { useGameStore } from "@/store/useGameStore";
import { ArkaSun, FinishBeacon, Lighting, Sky } from "./Environment";
import { LevelTrack } from "./LevelTrack";
import { Player } from "./Player";
import { QuizGate } from "./QuizGate";

const KEY_MAP = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "back", keys: ["ArrowDown", "KeyS"] },
  { name: "left", keys: ["ArrowLeft", "KeyA"] },
  { name: "right", keys: ["ArrowRight", "KeyD"] },
  { name: "jump", keys: ["Space"] },
];

export default function GameScene({ onReady }: { onReady?: () => void }) {
  const gateCount = useGameStore((s) => s.gateCount);
  const quality = useGameStore((s) => s.quality);
  const level = useMemo(() => buildLevel(gateCount), [gateCount]);

  return (
    <KeyboardControls map={KEY_MAP}>
      <Canvas
        dpr={quality === "low" ? [1, 1.25] : [1, 2]}
        gl={{ antialias: quality !== "low", powerPreference: "high-performance", stencil: false }}
        camera={{ fov: 60, near: 0.1, far: 200, position: [0, 4.2, 10] }}
        onCreated={() => onReady?.()}
      >
        <PerformanceMonitor
          onDecline={() => useGameStore.setState({ quality: "low" })}
          onIncline={() => useGameStore.setState((s) => ({ quality: s.quality === "low" ? "mid" : s.quality }))}
        />
        <AdaptiveDpr pixelated />
        <Lighting />
        <Sky />
        <ArkaSun />
        <Suspense fallback={null}>
          <Physics gravity={[0, 0, 0]}>
            <LevelTrack level={level} />
            {level.gates.map((g) => (
              <QuizGate key={g.index} gate={g} />
            ))}
            <FinishBeacon level={level} />
            <Player level={level} />
          </Physics>
        </Suspense>
      </Canvas>
    </KeyboardControls>
  );
}
