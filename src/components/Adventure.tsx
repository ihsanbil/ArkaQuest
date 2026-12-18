"use client";

// Perangkai halaman petualangan: kanvas 3D (dimuat hanya di browser) + lapisan UI,
// serta tombol global E (interaksi / lanjut dialog) dan Esc (jeda).

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getSavedCharacter } from "@/lib/characters";
import { detectQuality, isTouchDevice } from "@/lib/device";
import { sesiKelas, statusRoom } from "@/lib/kelas";
import { terimaPaketDariUrl } from "@/lib/paket";
import { pesanGalat } from "@/lib/supabase";
import { useGameStore } from "@/store/useGameStore";
import { HUD } from "./ui/HUD";
import { CompleteScreen, PauseMenu, SesiBerakhir, StartOverlay } from "./ui/Overlays";
import { DialogBox, QuizPanel } from "./ui/Panels";
import { VirtualJoystick } from "./ui/VirtualJoystick";

const GameScene = dynamic(() => import("./canvas/GameScene"), { ssr: false });
const noSubscribe = () => () => {};

const POLL_MS = 3000; // polling status kelas (bukan Realtime: hemat kuota paket gratis)

export function Adventure() {
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const touch = useSyncExternalStore(noSubscribe, isTouchDevice, () => false);
  const phase = useGameStore((s) => s.phase);

  useEffect(() => {
    // Khusus development: skrip uji otomatis (Playwright) membaca & mengatur store.
    if (process.env.NODE_ENV === "development") (window as unknown as { __arka: typeof useGameStore }).__arka = useGameStore;
    terimaPaketDariUrl(); // tautan guru boleh langsung ke /petualangan?paket=...
    // /petualangan?kelas=1 → mode kelas dengan sesi hasil gabung PIN di menu utama.
    const kelas = new URLSearchParams(window.location.search).has("kelas") ? sesiKelas.snapshot() : null;
    useGameStore.getState().init(getSavedCharacter(), detectQuality(), kelas);
    if (!kelas) return;

    let aktif = true;
    const tarik = async () => {
      try {
        const st = await statusRoom(kelas.token);
        if (aktif) useGameStore.getState().terapkanStatus(st, Date.now());
      } catch (e) {
        const m = pesanGalat(e);
        // Token tidak berlaku (dikeluarkan guru / data dihapus): hentikan polling.
        if (/Sesi kelas|dikeluarkan/.test(m)) {
          aktif = false;
          sesiKelas.hapus();
          setGalat(m);
        }
      }
    };
    void tarik();
    const t = setInterval(() => aktif && void tarik(), POLL_MS);
    return () => {
      aktif = false;
      clearInterval(t);
    };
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
      {galat && <SesiBerakhir pesan={galat} />}
    </main>
  );
}
