"use client";

// Merangkai arena: kanvas 3D (dimuat hanya di browser) + lapisan UI 2D.
// roomId "latihan" → LocalBackend. Mode kelas (SupabaseBackend) menyusul.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { KUIS_DEMO_PAHLAWAN } from "@/data/kuis-demo-pahlawan";
import { LocalBackend } from "@/lib/backend/LocalBackend";
import { detectQuality, isTouchDevice } from "@/lib/device";
import { useGameStore } from "@/store/useGameStore";
import { HUD } from "./ui/HUD";
import { FinishScreen, StartOverlay } from "./ui/Overlays";
import { QuizModal } from "./ui/QuizModal";
import { VirtualJoystick } from "./ui/VirtualJoystick";
import { getSavedCharacter } from "@/lib/characters";

const GameScene = dynamic(() => import("./canvas/GameScene"), { ssr: false });

// Deteksi layar sentuh hanya di browser; server selalu menganggap false.
const noSubscribe = () => () => {};
export function Arena({ roomId }: { roomId: string }) {
  const [run, setRun] = useState(0); // naik saat "Main Lagi" → kanvas dibuat ulang
  const [loading, setLoading] = useState(true);
  const touch = useSyncExternalStore(noSubscribe, isTouchDevice, () => false);
  const phase = useGameStore((s) => s.phase);
  const isPractice = roomId === "latihan";

  const begin = useCallback(() => {
    useGameStore.getState().init(new LocalBackend(KUIS_DEMO_PAHLAWAN), getSavedCharacter(), detectQuality());
  }, []);

  useEffect(() => {
    if (isPractice) begin();
  }, [isPractice, begin]);

  if (!isPractice) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <h1 className="font-judul text-2xl text-arka-500">Mode kelas segera hadir</h1>
          <p className="mt-2 text-mori-100">Room “{roomId}” membutuhkan server. Sementara itu, cobalah Mode Latihan.</p>
          <Link href="/play/latihan" className="mt-4 inline-block rounded-xl bg-arka-500 px-5 py-3 font-bold text-sogan-950">
            Mode Latihan
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="arena bg-kabut">
      <GameScene key={run} onReady={() => setLoading(false)} />
      <HUD />
      {touch && phase === "playing" && <VirtualJoystick />}
      <QuizModal />
      <StartOverlay loading={loading} touch={touch} />
      <FinishScreen
        onRestart={() => {
          begin();
          setRun((r) => r + 1);
        }}
      />
    </main>
  );
}
