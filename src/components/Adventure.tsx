"use client";

// Perangkai halaman petualangan: kanvas 3D (dimuat hanya di browser) + lapisan UI,
// serta tombol global E (interaksi / lanjut dialog) dan Esc (jeda).

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getSavedCharacter } from "@/lib/characters";
import { detectQuality, isTouchDevice } from "@/lib/device";
import { terimaPaketDariUrl } from "@/lib/paket";
import { useGameStore } from "@/store/useGameStore";
import { HUD } from "./ui/HUD";
import { CompleteScreen, PauseMenu, StartOverlay } from "./ui/Overlays";
import { DialogBox, QuizPanel } from "./ui/Panels";
import { VirtualJoystick } from "./ui/VirtualJoystick";

const GameScene = dynamic(() => import("./canvas/GameScene"), { ssr: false });
const noSubscribe = () => () => {};

export function Adventure() {
  const [loading, setLoading] = useState(true);
  const touch = useSyncExternalStore(noSubscribe, isTouchDevice, () => false);
  const phase = useGameStore((s) => s.phase);

  useEffect(() => {
    terimaPaketDariUrl(); // tautan guru boleh langsung ke /petualangan?paket=...
    useGameStore.getState().init(getSavedCharacter(), detectQuality());
    // Khusus development: skrip uji otomatis (Playwright) membaca & mengatur store.
    if (process.env.NODE_ENV === "development") (window as unknown as { __arka: typeof useGameStore }).__arka = useGameStore;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useGameStore.getState();
      if (e.code === "Escape") {
        if (s.phase === "paused") s.resume();
        else if (!s.quiz) s.pause();
      } else if (e.code === "KeyE" || e.code === "Enter") {
        if (s.dialog) s.advanceDialog();
        else if (e.code === "KeyE" && !s.quiz) s.interact();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="arena">
      <GameScene onReady={() => setLoading(false)} />
      <HUD />
      {touch && phase === "playing" && <VirtualJoystick />}
      <DialogBox />
      <QuizPanel />
      <StartOverlay loading={loading} touch={touch} />
      <PauseMenu />
      <CompleteScreen />
    </main>
  );
}
