"use client";

// Panel beranda: pilih karakter, masuk Mode Latihan, atau gabung room dengan PIN.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { CHARACTERS, DEFAULT_CHARACTER, getSavedCharacter, saveCharacter, subscribeCharacter } from "@/lib/characters";

export function JoinPanel() {
  const router = useRouter();
  const character = useSyncExternalStore(subscribeCharacter, getSavedCharacter, () => DEFAULT_CHARACTER);
  const choose = saveCharacter;
  const [pin, setPin] = useState("");

  return (
    <div className="w-full max-w-md space-y-5">
      <form
        className="rounded-2xl border border-arka-500/50 bg-sogan-900/80 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{6}$/.test(pin)) router.push(`/play/${pin}`);
        }}
      >
        <label htmlFor="pin" className="text-xs uppercase tracking-[0.2em] text-mori-100/80">
          PIN room dari guru
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="pin"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            placeholder="123456"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="min-w-0 flex-1 rounded-xl border-2 border-kayu-600 bg-mori-50 px-4 py-3 text-center font-judul text-2xl tracking-[0.4em] text-sogan-950 outline-none focus:border-arka-500"
          />
          <button type="submit" disabled={pin.length !== 6} className="rounded-xl bg-arka-500 px-5 font-bold text-sogan-950 disabled:opacity-50">
            Gabung
          </button>
        </div>
      </form>

      <div>
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-mori-100/80">Pilih tokohmu</p>
        <div className="grid grid-cols-5 gap-2">
          {CHARACTERS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => choose(c.id)}
              aria-pressed={character === c.id}
              className={`rounded-xl border-2 p-2 text-center transition ${
                character === c.id ? "border-arka-500 bg-sogan-900" : "border-transparent bg-sogan-900/50 hover:border-arka-500/50"
              }`}
            >
              <span className="mx-auto mb-1 block size-8 rounded-full border-2 border-arka-500/70" style={{ background: c.warna }} />
              <span className="block text-[11px] font-semibold leading-tight text-mori-50">{c.nama}</span>
            </button>
          ))}
        </div>
        <p className="mt-1 text-center text-xs text-mori-100/70">{CHARACTERS.find((c) => c.id === character)?.peran}</p>
      </div>

      <Link
        href="/play/latihan"
        className="block rounded-2xl bg-arka-500 py-4 text-center text-lg font-bold text-sogan-950 shadow-lg shadow-arka-500/20 transition hover:bg-arka-400"
      >
        Mode Latihan — tanpa PIN
      </Link>
    </div>
  );
}
