// Beranda: tidak mengimpor three.js sama sekali agar cepat dimuat di HP.

import { BatikPattern } from "@/components/ui/BatikPattern";
import { JoinPanel } from "@/components/ui/JoinPanel";

export default function Home() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-10">
      <BatikPattern motif="kawung" color="#D4AF37" opacity={0.05} />
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-arka-500/15 blur-3xl" />

      <header className="relative mb-8 text-center">
        <div className="mx-auto mb-3 grid size-16 place-items-center rounded-full border-2 border-arka-500 bg-sogan-900 text-3xl shadow-[0_0_40px_#D4AF3755]" aria-hidden>
          ☀
        </div>
        <h1 className="kilau-arka font-judul text-5xl tracking-wide">ArkaQuest</h1>
        <p className="mt-2 text-mori-100">Jawab soal, buka gapura, temukan cahaya ilmu.</p>
      </header>

      <div className="relative flex w-full justify-center">
        <JoinPanel />
      </div>

      <footer className="relative mt-10 text-center text-xs text-mori-100/60">
        Guru? <a href="/host" className="text-arka-500 underline-offset-2 hover:underline">Buat kuis &amp; room</a> · PADECO 2026
      </footer>
    </main>
  );
}
