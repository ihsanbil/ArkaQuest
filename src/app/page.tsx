// Menu utama. Tidak mengimpor three.js agar cepat dimuat.

import { BatikPattern } from "@/components/ui/BatikPattern";
import { Icon } from "@/components/ui/Icon";
import { MainMenu } from "@/components/ui/MainMenu";

export default function Home() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-10">
      <BatikPattern motif="kawung" color="#E8A83A" opacity={0.05} />
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-arka-500/15 blur-3xl" />

      <header className="relative mb-8 text-center">
        <Icon name="arka" size={56} className="mx-auto text-arka-500" />
        <h1 className="kilau-arka mt-2 font-judul text-5xl tracking-wide">ArkaQuest</h1>
        <p className="mt-2 text-mori-100">Bermain untuk menjelajah, belajar untuk melangkah.</p>
      </header>

      <div className="relative flex w-full justify-center">
        <MainMenu />
      </div>

      <footer className="relative mt-10 text-center text-xs text-mori-100/50">PADECO 2026 · Vibe Coding</footer>
    </main>
  );
}
