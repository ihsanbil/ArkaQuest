"use client";

// HUD petualangan. Hanya menampilkan yang relevan saat itu:
//  - kiri atas: level, bilah XP, koin
//  - kanan atas: misi saat ini + tombol jeda
//  - atas tengah: papan soal saat berada di Simpang Tiga / Jembatan Persatuan
//  - bawah tengah: prompt interaksi, toast, kartu fakta

import { Kilatan } from "./Kilatan";
import { useEffect, useState } from "react";
import { IDX } from "@/lib/paket";
import { levelOf } from "@/lib/progress";
import { BRIDGE, WORLDS } from "@/lib/world/worlds";
import { useShallow } from "zustand/react/shallow";
import { currentQuest, useGameStore } from "@/store/useGameStore";
import { Icon } from "./Icon";
import { PetaMini } from "./PetaMini";
import { HatiBadge, SkillBar } from "./Skill";

const LETTERS = ["A", "B", "C", "D"];

export function HUD() {
  const phase = useGameStore((s) => s.phase);
  const busy = useGameStore((s) => s.dialog !== null || s.quiz !== null);
  if (phase !== "playing" && phase !== "paused") return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <Kilatan />
      <div className="flex items-start justify-between gap-3 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <div className="flex flex-col gap-2">
          <ProfileBadge />
          <KelasBadge />
          <HatiBadge />
        </div>
        <div className="flex flex-col items-end gap-2">
          <QuestTracker />
          <PetaMini />
        </div>
      </div>
      <HitungMundur />
      <SkillBar sembunyi={busy} />
      {!busy && <ZoneQuestion />}
      <div className="absolute inset-x-0 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-2 px-4">
        <FactCard />
        <Toast />
        {!busy && <InteractPrompt />}
      </div>
    </div>
  );
}

/** Detik tersisa sampai waktu `target` (ms lokal), diperbarui tiap 250 ms. */
function useSisaDetik(target: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (target === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [target]);
  return target === null ? null : Math.ceil((target - now) / 1000);
}

/** Mode kelas: poin resmi dari server, peringkat, dan sisa waktu kelas. */
function KelasBadge() {
  const kelas = useGameStore((s) => s.kelas);
  const sisa = useSisaDetik(kelas?.status === "playing" ? kelas.selesai : null);
  if (!kelas) return null;
  return (
    <div className="panel-sogan flex items-center gap-3 px-3 py-2 text-sm" data-testid="badge-kelas">
      <div>
        <div className="text-[11px] text-mori-100/70">Poin</div>
        <div className="font-bold text-arka-500" data-testid="poin">{kelas.score}</div>
      </div>
      <div className="border-l border-arka-500/30 pl-3">
        <div className="text-[11px] text-mori-100/70">Peringkat</div>
        <div className="font-bold text-mori-50">
          {kelas.rank > 0 ? `${kelas.rank}/${kelas.total}` : "-"}
        </div>
      </div>
      <div className="border-l border-arka-500/30 pl-3">
        <div className="text-[11px] text-mori-100/70">{kelas.status === "lobby" ? "PIN" : "Sisa waktu"}</div>
        <div className="flex items-center gap-1 font-bold text-mori-50">
          {kelas.status === "lobby" ? (
            kelas.pin
          ) : sisa !== null && sisa > 0 ? (
            <>
              <Icon name="jam" size={14} className="text-arka-500" />
              {Math.floor(sisa / 60)}:{String(sisa % 60).padStart(2, "0")}
            </>
          ) : (
            "-"
          )}
        </div>
      </div>
    </div>
  );
}

/** Angka besar 5..1 sebelum kelas dimulai. */
function HitungMundur() {
  const mulai = useGameStore((s) => (s.kelas?.status === "playing" ? s.kelas.mulai : null));
  const sisa = useSisaDetik(mulai);
  if (sisa === null || sisa <= 0 || sisa > 10) return null;
  return (
    <div className="absolute inset-0 grid place-items-center" role="status" aria-live="assertive">
      <div className="text-center">
        <p className="font-judul text-xl text-mori-50 drop-shadow">Berangkat ke Pulau Arka</p>
        <p className="kilau-arka font-judul text-8xl drop-shadow-lg">{sisa}</p>
      </div>
    </div>
  );
}

function ProfileBadge() {
  const xp = useGameStore((s) => s.profile.xp);
  const coins = useGameStore((s) => s.profile.coins);
  const { level, into, need } = levelOf(xp);
  return (
    <div className="panel-sogan flex items-center gap-3 px-3 py-2">
      <div className="grid size-10 place-items-center rounded-full border-2 border-arka-500 font-judul text-lg text-arka-500" aria-label={`Level ${level}`}>
        {level}
      </div>
      <div className="min-w-28">
        <div className="flex justify-between gap-2 text-[11px] text-mori-100/80">
          <span>Level {level}</span>
          <span>
            {into}/{need} XP
          </span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-sogan-950">
          <div className="h-full rounded-full bg-arka-500 transition-[width] duration-500" style={{ width: `${(into / need) * 100}%` }} />
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-l border-arka-500/30 pl-3" data-testid="koin">
        <span className="size-4 rounded-full border-2 border-arka-500 bg-arka-500/40" aria-hidden />
        <span className="font-bold text-mori-50">{coins}</span>
      </div>
    </div>
  );
}

function QuestTracker() {
  const quest = useGameStore(useShallow(currentQuest)); // useShallow: objek baru dengan isi sama tidak memicu render ulang
  const worldName = useGameStore((s) => WORLDS[s.world].nama);
  const coinCount = useGameStore((s) => s.run.coins.length);
  const coinTotal = useGameStore((s) => WORLDS[s.world].coins.length);
  const pause = useGameStore((s) => s.pause);
  return (
    <div className="flex items-start gap-2">
      <div className="panel-sogan max-w-64 px-3 py-2" data-testid="misi">
        <div className="text-[11px] text-arka-400">{worldName}</div>
        <div className="text-sm font-semibold leading-snug text-mori-50">{quest.title}</div>
        {quest.detail && <div className="text-xs text-mori-100/75">{quest.detail}</div>}
        {coinTotal > 0 && (
          <div className="mt-1 text-xs text-mori-100/60">
            Koin wilayah {coinCount}/{coinTotal}
          </div>
        )}
      </div>
      <button type="button" onClick={pause} className="panel-sogan pointer-events-auto grid size-10 place-items-center text-mori-50 hover:text-arka-500" aria-label="Jeda (Esc)">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <rect x="3" y="2" width="3.5" height="12" rx="1" fill="currentColor" />
          <rect x="9.5" y="2" width="3.5" height="12" rx="1" fill="currentColor" />
        </svg>
      </button>
    </div>
  );
}

/** Papan soal untuk tantangan yang dijawab dengan BERGERAK (jalur / pijakan). */
function ZoneQuestion() {
  const zone = useGameStore((s) => s.zone);
  const pathSolved = useGameStore((s) => s.pathSolved);
  const bridgeRow = useGameStore((s) => s.bridgeRow);
  const soalList = useGameStore((s) => s.soal);
  let idx: number | null = null;
  let hint = "";
  if (zone === "simpang" && !pathSolved) {
    idx = IDX.simpangTiga;
    hint = "Masuki jalur dengan jawaban yang benar. Jalur yang salah akan runtuh.";
  } else if (zone === "jembatan" && bridgeRow < BRIDGE.rows.length) {
    idx = IDX.jembatan[bridgeRow];
    hint = `Lompat ke pijakan yang benar (${bridgeRow + 1}/${BRIDGE.rows.length}).`;
  }
  if (idx === null) return null;
  const soal = soalList[idx];
  if (!soal) return null;
  return (
    <div className="absolute inset-x-0 top-24 flex justify-center px-4" role="status" data-testid="papan-soal">
      <div className="panel-mori max-w-xl px-5 py-3 text-center">
        <p className="font-semibold text-sogan-950">{soal.prompt}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2 text-sm text-sogan-900">
          {soal.choices.map((c, i) => (
            <span key={i} className="rounded-md bg-mori-100 px-2 py-0.5">
              <b className="text-kayu-700">{LETTERS[i]}</b> {c}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-kayu-700">{hint}</p>
      </div>
    </div>
  );
}

function InteractPrompt() {
  const near = useGameStore((s) => s.nearInteract);
  const label = useGameStore((s) => WORLDS[s.world].interactables.find((i) => i.id === s.nearInteract)?.label);
  const interact = useGameStore((s) => s.interact);
  const defeated = useGameStore((s) => s.guardian.defeated);
  const opened = useGameStore((s) => (near === "gerbangKeberanian" && s.gate1Open) || (near === "gerbangKejujuran" && s.gate2Open));
  if (!near || !label || opened || (near === "penjaga" && defeated)) return null;
  return (
    <button type="button" onClick={interact} className="panel-sogan pointer-events-auto flex items-center gap-2 px-3 py-2 text-sm text-mori-50" data-testid="prompt">
      <kbd className="grid size-7 place-items-center rounded-md border-2 border-arka-500 bg-sogan-950 font-bold text-arka-500">E</kbd>
      {label}
    </button>
  );
}

function Toast() {
  const toast = useGameStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div key={toast} className="panel-sogan pop-masuk px-4 py-1.5 text-sm font-semibold text-arka-400" role="status">
      {toast}
    </div>
  );
}

function FactCard() {
  const fact = useGameStore((s) => s.fact);
  if (!fact) return null;
  return (
    <div className="panel-mori flex max-w-md items-start gap-2 px-4 py-2 text-sm text-sogan-950" role="status">
      <Icon name="arka" size={18} className="mt-0.5 shrink-0 text-kayu-700" />
      <p>
        <b className="text-pisang-700">Benar. </b>
        {fact}
      </p>
    </div>
  );
}
