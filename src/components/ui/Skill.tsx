"use client";

// UI Pulau Arka: bilah skill + energi kawung, hati, duel monster liar,
// monster kiriman teman (tangkis), dan daftar target Kirim Monster.
// Teks seminimal mungkin: ikon + angka, label lengkap ada di title/aria-label.

import { useEffect, useState } from "react";
import { BIAYA, ENERGI_MAKS, type Skill } from "@/lib/penilai";
import { HATI_MAKS, useGameStore } from "@/store/useGameStore";
import { BatikPattern } from "./BatikPattern";
import { Icon, type IconName } from "./Icon";

const HURUF = ["A", "B", "C"];

// ---------- Energi: bunga kawung yang mekar ----------

/**
 * Motif kawung = empat kelopak mengelilingi satu inti: pas untuk 5 energi.
 * Kelopak terisi satu per satu, inti menyala saat energi penuh.
 */
export function EnergiKawung({ energi, size = 44 }: { energi: number; size?: number }) {
  const kelopak = [
    { cx: 12, cy: 6, rot: 0 },
    { cx: 18, cy: 12, rot: 90 },
    { cx: 12, cy: 18, rot: 0 },
    { cx: 6, cy: 12, rot: 90 },
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={`Energi ${energi} dari ${ENERGI_MAKS}`}>
      {kelopak.map((k, i) => (
        <ellipse
          key={i}
          cx={k.cx}
          cy={k.cy}
          rx={3.2}
          ry={5.2}
          transform={`rotate(${k.rot} ${k.cx} ${k.cy})`}
          fill={i < energi ? "#E8A83A" : "#3B2314"}
          stroke="#E8A83A"
          strokeWidth={0.9}
          className="transition-[fill] duration-500"
        />
      ))}
      <circle cx={12} cy={12} r={2.1} fill={energi >= ENERGI_MAKS ? "#FFF1C2" : "#3F2716"} stroke="#E8A83A" strokeWidth={0.9} />
    </svg>
  );
}

// ---------- Bilah skill ----------

type Tombol = { id: Skill | "monster"; ikon: IconName; nama: string; tombol: string; cara: string };
const SKILL: Tombol[] = [
  { id: "obor", ikon: "api", nama: "Obor", tombol: "Q", cara: "Saat membaca prasasti: coret satu jawaban salah" },
  { id: "tameng", ikon: "tameng", nama: "Tameng", tombol: "1", cara: "Tahan satu monster kiriman teman" },
  { id: "semangat", ikon: "kilat", nama: "Semangat", tombol: "2", cara: "Jawaban benar berikutnya ×2" },
  { id: "monster", ikon: "taring", nama: "Kirim Monster", tombol: "3", cara: "Serang teman yang poinnya lebih tinggi" },
];

/** sembunyi: panel soal/dialog terbuka; tombol pintas tetap aktif (Q untuk Obor). */
export function SkillBar({ sembunyi = false }: { sembunyi?: boolean }) {
  const world = useGameStore((s) => s.world);
  const energi = useGameStore((s) => s.energi);
  const tameng = useGameStore((s) => s.tameng);
  const semangat = useGameStore((s) => s.semangat);
  const kelas = useGameStore((s) => s.mode === "kelas");
  const seranganAktif = useGameStore((s) => s.seranganAktif);
  const quizTerbuka = useGameStore((s) => s.quiz !== null && s.quiz.result === null && s.quiz.coret.length === 0);
  const pakai = useGameStore((s) => s.pakaiSkill);

  // Tombol pintas: Q saat panel soal terbuka; 1–3 hanya saat tidak ada panel (angka dipakai untuk menjawab).
  useEffect(() => {
    if (world !== "pulau-arka") return;
    const onKey = (e: KeyboardEvent) => {
      const s = useGameStore.getState();
      if (s.phase !== "playing" || s.duel || s.serangan || s.dialog) return;
      if (e.code === "KeyQ") void s.pakaiSkill("obor");
      if (s.quiz) return;
      if (e.code === "Digit1") void s.pakaiSkill("tameng");
      if (e.code === "Digit2") void s.pakaiSkill("semangat");
      if (e.code === "Digit3") void s.pakaiSkill("monster");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [world]);

  if (world !== "pulau-arka" || sembunyi) return null;
  return (
    <div className="pointer-events-auto absolute right-3 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-2" data-testid="skill">
      <div className="panel-sogan grid place-items-center p-1" title={`Energi ${energi}/${ENERGI_MAKS}: +1 tiap jawaban benar & menang lawan monster`}>
        <EnergiKawung energi={energi} />
      </div>
      {SKILL.map((k) => {
        const hanyaKelas = (k.id === "tameng" || k.id === "monster") && !kelas;
        const mati = k.id === "monster" && kelas && !seranganAktif;
        const aktif = (k.id === "tameng" && tameng) || (k.id === "semangat" && semangat) || (k.id === "obor" && quizTerbuka);
        const cukup = energi >= BIAYA[k.id];
        const redup = hanyaKelas || mati || !cukup || (k.id === "obor" && !quizTerbuka);
        const keterangan = hanyaKelas ? "khusus kelas live" : mati ? "dimatikan guru" : `${BIAYA[k.id]} energi`;
        return (
          <button
            key={k.id}
            type="button"
            onClick={() => void pakai(k.id)}
            title={`${k.nama} (${k.tombol}): ${k.cara}. ${keterangan}`}
            aria-label={`${k.nama}: ${k.cara}, ${keterangan}`}
            className={`relative grid size-12 place-items-center rounded-full border-2 transition ${
              aktif ? "border-arka-400 bg-arka-500 text-sogan-950 shadow-[0_0_14px_#F0BB5C]" : "border-arka-500/60 bg-sogan-950/85 text-arka-500 hover:border-arka-400"
            } ${redup && !aktif ? "opacity-45" : ""} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-arka-400`}
          >
            <Icon name={k.ikon} size={22} />
            {/* Biaya energi sebagai titik, bukan teks */}
            <span className="absolute -bottom-1 flex gap-0.5" aria-hidden>
              {Array.from({ length: BIAYA[k.id] }, (_, i) => (
                <span key={i} className="size-1.5 rounded-full border border-sogan-950 bg-arka-500" />
              ))}
            </span>
            <kbd className="absolute -left-1 -top-1 hidden size-4 place-items-center rounded bg-sogan-900 text-[9px] font-bold text-mori-100 sm:grid" aria-hidden>
              {k.tombol}
            </kbd>
          </button>
        );
      })}
    </div>
  );
}

// ---------- Hati ----------

export function HatiBadge() {
  const world = useGameStore((s) => s.world);
  const hati = useGameStore((s) => s.hati);
  if (world !== "pulau-arka") return null;
  return (
    <div className="panel-sogan flex w-fit items-center gap-1 px-2 py-1.5" aria-label={`Hati ${hati} dari ${HATI_MAKS}`} data-testid="hati">
      {Array.from({ length: HATI_MAKS }, (_, i) => (
        <Icon key={i} name="hati" size={18} className={i < hati ? "fill-terakota-700 text-terakota-700" : "text-mori-100/40"} />
      ))}
    </div>
  );
}

// ---------- Pilihan jawaban bersama ----------

function Pilihan({
  choices,
  picked,
  kunci,
  terkunci,
  onPick,
}: {
  choices: string[];
  picked: number | null;
  kunci: number | null;
  terkunci: boolean;
  onPick: (i: number) => void;
}) {
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-3">
      {choices.map((c, i) => {
        const benar = kunci === i;
        const salah = picked === i && kunci !== null && kunci !== i;
        const tone = benar
          ? "border-pisang-700 bg-pisang-700 text-white"
          : salah
            ? "border-terakota-700 bg-terakota-700 text-white"
            : picked === i
              ? "border-arka-500 bg-white"
              : "border-kayu-600/40 bg-white/70 text-sogan-950 hover:border-arka-500 hover:bg-white";
        return (
          <button
            key={i}
            type="button"
            disabled={terkunci}
            onClick={() => onPick(i)}
            className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2.5 text-left font-semibold transition ${tone}`}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sogan-900 text-xs text-arka-500">{HURUF[i]}</span>
            <span className="flex-1">{c}</span>
            {benar && <Icon name="benar" />}
            {salah && <Icon name="salah" />}
          </button>
        );
      })}
    </div>
  );
}

/** Tombol angka 1–3 untuk memilih jawaban di panel yang sedang terbuka. */
function useAngka(aktif: boolean, onPick: (i: number) => void, onLanjut?: () => void) {
  useEffect(() => {
    if (!aktif && !onLanjut) return;
    const onKey = (e: KeyboardEvent) => {
      if (aktif && /^Digit[1-3]$/.test(e.code)) onPick(Number(e.code.slice(5)) - 1);
      else if (onLanjut && (e.code === "Enter" || e.code === "KeyE")) onLanjut();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aktif, onPick, onLanjut]);
}

// ---------- Duel monster liar ----------

export function DuelPanel() {
  const duel = useGameStore((s) => s.duel);
  const soal = useGameStore((s) => (s.duel ? s.soal[s.duel.idx] : null));
  const jawab = useGameStore((s) => s.jawabDuel);
  const tutup = useGameStore((s) => s.tutupDuel);
  const menunggu = useGameStore((s) => s.busy);
  const hati = useGameStore((s) => s.hati);
  useAngka(!!duel && !duel.result && !!soal && !menunggu, (i) => void jawab(i), duel?.result ? tutup : undefined);
  if (!duel) return null;
  const menang = duel.result === "correct";
  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <div className="panel-mori panel-naik relative w-full max-w-2xl overflow-hidden" role="dialog" aria-label="Duel monster" data-testid="duel">
        <BatikPattern motif="parang" color="#A8402A" opacity={0.06} />
        <div className="relative flex items-center gap-2 bg-terakota-700 px-4 py-2 text-mori-50">
          <Icon name="taring" />
          <span className="font-judul">Buto menghadang</span>
          <span className="ml-auto flex items-center gap-1 text-xs" title="Soal yang pernah kamu jawab">
            <Icon name="ulang" size={16} /> soal {duel.idx + 1}
          </span>
        </div>
        <div className="relative p-4">
          {!soal ? (
            <p className="text-sogan-900">Memuat soal...</p>
          ) : (
            <>
              <p className="text-lg font-semibold leading-snug text-sogan-950">{soal.prompt}</p>
              <Pilihan choices={soal.choices} picked={duel.picked} kunci={duel.kunci} terkunci={duel.result !== null || menunggu} onPick={(i) => void jawab(i)} />
            </>
          )}
          {duel.result && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className={`flex items-center gap-2 text-sm font-semibold ${menang ? "text-pisang-700" : "text-terakota-700"}`}>
                <Icon name={menang ? "piala" : "hati"} />
                {menang ? "Buto kabur. +10 XP, +1 koin" : hati > 0 ? `Hati tersisa ${hati}` : "Hatimu habis, kembali ke titik aman"}
              </p>
              <button type="button" onClick={tutup} autoFocus className="rounded-xl bg-arka-500 px-5 py-2 font-bold text-sogan-950 hover:bg-arka-400">
                Lanjut
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Monster kiriman teman ----------

export function SeranganPanel() {
  const sr = useGameStore((s) => s.serangan);
  const tangkis = useGameStore((s) => s.tangkis);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!sr || sr.hasil) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [sr]);
  const sisa = sr ? Math.max(0, sr.berakhir - now) : 0;
  const habis = !!sr && !sr.hasil && sisa <= 0;
  useAngka(!!sr && !sr.hasil && sr.picked === null && !habis, (i) => void tangkis(i));
  if (!sr) return null;
  const frac = Math.min(1, sisa / 10000);
  const lingkar = 2 * Math.PI * 20;
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-terakota-700/25 p-3" role="alertdialog" aria-label={`Monster dari ${sr.dari}`} data-testid="serangan">
      <div className="panel-mori relative w-full max-w-xl overflow-hidden">
        <div className="flex items-center gap-3 bg-sogan-950 px-4 py-2 text-mori-50">
          <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
            <circle cx="24" cy="24" r="20" fill="none" stroke="#3B2314" strokeWidth="5" />
            <circle
              cx="24"
              cy="24"
              r="20"
              fill="none"
              stroke={frac > 0.35 ? "#F0BB5C" : "#C0392B"}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={lingkar}
              strokeDashoffset={lingkar * (1 - frac)}
              transform="rotate(-90 24 24)"
            />
            <text x="24" y="29" textAnchor="middle" fontSize="15" fontWeight="700" fill="#FFF7EC">
              {Math.ceil(sisa / 1000)}
            </text>
          </svg>
          <div>
            <div className="flex items-center gap-1.5 font-judul text-lg text-arka-500">
              <Icon name="taring" /> {sr.dari}
            </div>
            <div className="text-xs text-mori-100/80">Jawab benar untuk menangkis</div>
          </div>
        </div>
        <div className="p-4">
          <p className="text-lg font-semibold leading-snug text-sogan-950">{sr.prompt}</p>
          <Pilihan choices={sr.choices} picked={sr.picked} kunci={sr.kunci} terkunci={sr.picked !== null || habis} onPick={(i) => void tangkis(i)} />
          {(sr.hasil || habis) && (
            <p className={`mt-3 flex items-center gap-2 text-sm font-semibold ${sr.hasil === "blocked" ? "text-pisang-700" : "text-terakota-700"}`}>
              <Icon name={sr.hasil === "blocked" ? "tameng" : "taring"} />
              {sr.hasil === "blocked" ? "Tertangkis" : sr.hasil === "hit" ? "Monster mengenaimu" : "Waktu habis"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Target Kirim Monster ----------

export function TargetPicker() {
  const buka = useGameStore((s) => s.pilihTarget);
  const targets = useGameStore((s) => s.targets);
  const kirim = useGameStore((s) => s.kirimKe);
  const batal = useGameStore((s) => s.batalPilih);
  if (!buka) return null;
  return (
    <div className="absolute right-20 top-1/2 z-40 w-60 -translate-y-1/2" role="dialog" aria-label="Pilih teman yang dikirimi monster" data-testid="target">
      <div className="panel-sogan p-2">
        <div className="mb-1 flex items-center gap-2 px-1 text-arka-500">
          <Icon name="taring" size={18} />
          <span className="text-sm font-semibold">Kirim ke</span>
          <button type="button" onClick={batal} className="ml-auto rounded p-0.5 text-mori-100/70 hover:text-mori-50" aria-label="Tutup (Esc)">
            <Icon name="salah" size={16} />
          </button>
        </div>
        {targets.length === 0 ? (
          <p className="px-1 py-2 text-xs text-mori-100/75">Belum ada teman dengan poin lebih tinggi darimu.</p>
        ) : (
          <ul className="grid gap-1">
            {targets.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  disabled={t.busy}
                  onClick={() => void kirim(t.id)}
                  className="flex w-full items-center gap-2 rounded-lg bg-sogan-900/80 px-2 py-1.5 text-left text-sm text-mori-50 hover:bg-kayu-700 disabled:opacity-40"
                  title={t.busy ? "Sedang dikejar monster lain" : `Kirim monster ke ${t.nickname}`}
                >
                  <Icon name="orang" size={16} className="text-arka-400" />
                  <span className="flex-1 truncate">{t.nickname}</span>
                  <span className="font-bold text-arka-500">{t.score}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
