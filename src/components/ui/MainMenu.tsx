"use client";

// Menu utama: profil (level, XP, koin, pencapaian), pilih tokoh, mulai petualangan.
// Data profil dibaca dari localStorage lewat useSyncExternalStore (aman untuk SSR).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CHARACTERS, DEFAULT_CHARACTER, getSavedCharacter, saveCharacter, subscribeCharacter } from "@/lib/characters";
import { gabungKelas } from "@/lib/kelas";
import { namaPemain } from "@/lib/laporan";
import { pesanGalat, supabase } from "@/lib/supabase";
import { PAKET_BAWAAN, paketAktif, terimaPaketDariUrl } from "@/lib/paket";
import { ACHIEVEMENTS, EMPTY_PROFILE, type AchievementId, levelOf, profileSnapshot, subscribeProfile } from "@/lib/progress";
import { Icon } from "./Icon";

export function MainMenu() {
  const character = useSyncExternalStore(subscribeCharacter, getSavedCharacter, () => DEFAULT_CHARACTER);
  const profile = useSyncExternalStore(subscribeProfile, profileSnapshot, () => EMPTY_PROFILE);
  const nama = useSyncExternalStore(namaPemain.subscribe, namaPemain.snapshot, () => "");
  const paket = useSyncExternalStore(paketAktif.subscribe, paketAktif.snapshot, () => PAKET_BAWAAN);
  const { level, into, need } = levelOf(profile.xp);

  // Siswa membuka tautan dari guru (/?paket=...): paket soal guru langsung terpasang.
  useEffect(() => {
    terimaPaketDariUrl();
  }, []);

  return (
    <div className="w-full max-w-md space-y-5">
      <section className="panel-sogan flex items-center gap-4 p-4" aria-label="Profil">
        <div className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-arka-500 font-judul text-2xl text-arka-500">{level}</div>
        <div className="flex-1">
          <div className="flex justify-between text-sm text-mori-100">
            <span>Level {level}</span>
            <span className="text-mori-100/70">
              {into}/{need} XP
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sogan-950">
            <div className="h-full rounded-full bg-arka-500" style={{ width: `${(into / need) * 100}%` }} />
          </div>
          <div className="mt-2 flex gap-4 text-xs text-mori-100/75">
            <span>{profile.coins} koin</span>
            <span>{profile.completed.length} wilayah selesai</span>
          </div>
        </div>
      </section>

      <section className="grid gap-2" aria-label="Pemain dan paket soal">
        <label className="flex items-center gap-3 rounded-xl bg-sogan-900/70 px-3 py-2">
          <Icon name="orang" className="shrink-0 text-arka-500" />
          <span className="sr-only">Nama pemain</span>
          <input
            value={nama}
            onChange={(e) => namaPemain.simpan(e.target.value)}
            placeholder="Tulis namamu (untuk laporan ke guru)"
            maxLength={40}
            className="w-full bg-transparent text-mori-50 placeholder:text-mori-100/45 focus:outline-none"
            data-testid="nama"
          />
        </label>
        <div className="flex items-center gap-3 rounded-xl bg-sogan-900/70 px-3 py-2 text-sm">
          <Icon name="buku" className="shrink-0 text-arka-500" />
          <span className="text-mori-100/70">Paket soal:</span>
          <span className="truncate font-semibold text-mori-50" data-testid="paket-aktif">{paket.judul}</span>
        </div>
      </section>

      <section aria-label="Pilih tokoh">
        <p className="mb-2 text-sm text-mori-100/80">Pilih tokohmu</p>
        <div className="grid grid-cols-5 gap-2">
          {CHARACTERS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => saveCharacter(c.id)}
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
      </section>

      {supabase && <GabungKelas nama={nama} character={character} />}

      <Link
        href="/petualangan"
        className={`flex items-center justify-center gap-2 rounded-2xl py-3 font-bold transition ${
          supabase ? "border-2 border-arka-500 text-arka-500 hover:bg-sogan-900" : "bg-arka-500 py-4 text-lg text-sogan-950 shadow-lg hover:bg-arka-400"
        }`}
      >
        <Icon name="gapura" size={22} />
        Mode Latihan (main sendiri)
      </Link>

      <Link href="/guru" className="flex items-center justify-center gap-2 rounded-2xl border-2 border-arka-500/60 py-3 font-bold text-mori-50 transition hover:bg-sogan-900">
        <Icon name="pena" />
        Ruang Guru
      </Link>

      <section aria-label="Pencapaian">
        <p className="mb-2 text-sm text-mori-100/80">Pencapaian</p>
        <ul className="grid grid-cols-3 gap-2">
          {(Object.keys(ACHIEVEMENTS) as AchievementId[]).map((id) => {
            const got = profile.achievements.includes(id);
            return (
              <li key={id} title={ACHIEVEMENTS[id].syarat} className={`rounded-xl border p-2 text-center ${got ? "border-arka-500 bg-sogan-900" : "border-mori-100/15 bg-sogan-900/40"}`}>
                <Icon name="arka" size={22} className={`mx-auto ${got ? "text-arka-500" : "text-mori-100/25"}`} />
                <span className={`mt-1 block text-[11px] leading-tight ${got ? "text-mori-50" : "text-mori-100/50"}`}>{ACHIEVEMENTS[id].nama}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/** Gabung kelas live dengan PIN dari layar guru. */
function GabungKelas({ nama, character }: { nama: string; character: Parameters<typeof gabungKelas>[2] }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [status, setStatus] = useState<{ sibuk: boolean; galat: string | null }>({ sibuk: false, galat: null });

  const gabung = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return setStatus({ sibuk: false, galat: "Tulis namamu dulu di atas." });
    setStatus({ sibuk: true, galat: null });
    try {
      await gabungKelas(pin, nama, character);
      router.push("/petualangan?kelas=1");
    } catch (err) {
      setStatus({ sibuk: false, galat: pesanGalat(err) });
    }
  };

  return (
    <form onSubmit={gabung} className="panel-sogan p-3" aria-label="Gabung kelas">
      <label htmlFor="pin" className="text-sm text-mori-100/80">
        Gabung kelas dengan PIN dari layar guru
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="pin"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="off"
          placeholder="000000"
          className="w-full rounded-xl bg-mori-50 px-3 py-3 text-center font-judul text-2xl tracking-[0.4em] text-sogan-950 placeholder:text-sogan-950/25"
          data-testid="pin"
        />
        <button
          type="submit"
          disabled={pin.length !== 6 || status.sibuk}
          className="flex shrink-0 items-center gap-2 rounded-xl bg-arka-500 px-5 text-lg font-bold text-sogan-950 hover:bg-arka-400 disabled:opacity-50"
        >
          <Icon name="gapura" />
          {status.sibuk ? "..." : "Gabung"}
        </button>
      </div>
      {status.galat && (
        <p className="mt-2 text-sm text-[#E5989B]" role="alert">
          {status.galat}
        </p>
      )}
    </form>
  );
}
