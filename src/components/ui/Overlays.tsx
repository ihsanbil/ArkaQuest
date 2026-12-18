"use client";

// Layar penuh di atas dunia 3D: pembuka, menu jeda, dan hasil wilayah.

import Link from "next/link";
import { useState } from "react";
import { ringkasanTeks } from "@/lib/laporan";
import { ACHIEVEMENTS, levelOf } from "@/lib/progress";
import { WORLDS } from "@/lib/world/worlds";
import { useGameStore } from "@/store/useGameStore";
import { BatikPattern } from "./BatikPattern";
import { Icon, type IconName } from "./Icon";

function Card({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-sogan-950/60 p-4 backdrop-blur-[2px]">
      <div className="panel-sogan relative w-full max-w-md overflow-hidden p-6 text-center" role="dialog" aria-label={label}>
        <BatikPattern motif="kawung" color="#D4AF37" opacity={0.07} />
        <div className="relative">{children}</div>
      </div>
    </div>
  );
}

const KEYS_DESKTOP: [IconName, string, string][] = [
  ["kibor", "W A S D", "berjalan"],
  ["lompat", "Spasi", "melompat"],
  ["sentuh", "E", "bicara, baca prasasti"],
  ["geser", "Seret mouse", "memutar kamera"],
];
const KEYS_TOUCH: [IconName, string, string][] = [
  ["geser", "Joystick kiri", "berjalan"],
  ["lompat", "Tombol lompat", "melompat"],
  ["sentuh", "Tombol E", "bicara, baca prasasti"],
  ["geser", "Seret layar kanan", "memutar kamera"],
];

export function StartOverlay({ loading, touch }: { loading: boolean; touch: boolean }) {
  const phase = useGameStore((s) => s.phase);
  const start = useGameStore((s) => s.start);
  const mode = useGameStore((s) => s.mode);
  const kelas = useGameStore((s) => s.kelas);
  if (phase !== "ready" && phase !== "loading") return null;
  return (
    <Card label="Mulai">
      <p className="text-xs tracking-[0.2em] text-mori-100/70">{mode === "kelas" ? `KELAS · PIN ${kelas?.pin ?? ""}` : "ARKA WORLD · MODE LATIHAN"}</p>
      <h1 className="kilau-arka mt-1 font-judul text-3xl">{mode === "kelas" ? (kelas?.judul ?? "Menghubungkan...") : "Alun-Alun Arka"}</h1>
      <p className="mt-3 text-sm leading-relaxed text-mori-100">
        {mode === "kelas"
          ? "Kamu akan menunggu di Alun-Alun bersama teman sekelas. Saat guru menekan Mulai, semua berangkat ke Lembah Pahlawan. Poinmu tampil di layar guru."
          : "Jelajahi dunia, bicara dengan para tokoh, dan jawab pertanyaan untuk membuka jalan. Setiap jawaban benar menambah XP."}
      </p>
      <ul className="mt-4 grid gap-2 text-left text-sm">
        {(touch ? KEYS_TOUCH : KEYS_DESKTOP).map(([icon, key, what]) => (
          <li key={key} className="flex items-center gap-3 rounded-lg bg-sogan-950/50 px-3 py-2">
            <Icon name={icon} className="shrink-0 text-arka-500" />
            <span className="font-semibold text-mori-50">{key}</span>
            <span className="text-mori-100/70">{what}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={loading || (mode === "kelas" && !kelas)}
        onClick={start}
        className="mt-6 w-full rounded-xl bg-arka-500 py-3 text-lg font-bold text-sogan-950 shadow-lg transition hover:bg-arka-400 disabled:opacity-60"
      >
        {loading ? "Memuat dunia..." : mode === "kelas" ? "Masuk ke Alun-Alun" : "Mulai Menjelajah"}
      </button>
    </Card>
  );
}

export function PauseMenu() {
  const phase = useGameStore((s) => s.phase);
  const resume = useGameStore((s) => s.resume);
  const muted = useGameStore((s) => s.muted);
  const setMuted = useGameStore((s) => s.setMuted);
  const world = useGameStore((s) => s.world);
  const enterWorld = useGameStore((s) => s.enterWorld);
  const mode = useGameStore((s) => s.mode);
  if (phase !== "paused") return null;
  const btn = "flex w-full items-center justify-center gap-2 rounded-xl py-3 font-bold";
  return (
    <Card label="Jeda">
      <h2 className="font-judul text-3xl text-arka-500">Jeda</h2>
      <div className="mt-5 grid gap-2">
        <button type="button" onClick={resume} className={`${btn} bg-arka-500 text-sogan-950 hover:bg-arka-400`} autoFocus>
          Lanjutkan
        </button>
        <button type="button" onClick={() => setMuted(!muted)} className={`${btn} border-2 border-arka-500/60 text-mori-50 hover:bg-sogan-950`}>
          <Icon name={muted ? "bisu" : "suara"} />
          {muted ? "Suara mati" : "Suara hidup"}
        </button>
        {world !== "alun-alun" && mode === "latihan" && (
          <button type="button" onClick={() => enterWorld("alun-alun")} className={`${btn} border-2 border-arka-500/60 text-mori-50 hover:bg-sogan-950`}>
            <Icon name="gapura" />
            Kembali ke Alun-Alun
          </button>
        )}
        <Link href="/" className={`${btn} text-mori-100/80 hover:text-arka-500`}>
          <Icon name="rumah" />
          Menu utama
        </Link>
      </div>
    </Card>
  );
}

export function CompleteScreen() {
  const phase = useGameStore((s) => s.phase);
  const run = useGameStore((s) => s.run);
  const xp = useGameStore((s) => s.profile.xp);
  const world = useGameStore((s) => s.world);
  const earned = useGameStore((s) => s.newAchievements);
  const enterWorld = useGameStore((s) => s.enterWorld);
  const hasilKelas = useGameStore((s) => s.hasilKelas);
  if (phase !== "complete") return null;
  if (hasilKelas) return <HasilKelas />;
  const { level } = levelOf(xp);
  const total = WORLDS[world].coins.length;
  return (
    <Card label="Wilayah selesai">
      <Icon name="piala" size={40} className="mx-auto text-arka-500" />
      <p className="mt-2 text-xs tracking-[0.2em] text-mori-100/70">WILAYAH SELESAI</p>
      <h2 className="kilau-arka mt-1 font-judul text-3xl">{WORLDS[world].nama}</h2>
      <dl className="mt-5 grid grid-cols-3 gap-2 text-sm" data-testid="hasil">
        <Stat label="XP didapat" value={`+${run.xp}`} />
        <Stat label="Koin" value={`${run.coins.length}/${total}`} />
        <Stat label="Benar sekali coba" value={`${run.firstTry}/${run.answered}`} />
      </dl>
      <p className="mt-3 text-sm text-mori-100/80">Sekarang kamu Level {level}.</p>
      <SalinHasil />
      {earned.length > 0 && (
        <ul className="mt-4 grid gap-2 text-left">
          {earned.map((a) => (
            <li key={a} className="flex items-center gap-3 rounded-lg border border-arka-500/40 bg-sogan-950/50 px-3 py-2">
              <Icon name="arka" className="shrink-0 text-arka-500" />
              <div>
                <div className="font-semibold text-mori-50">{ACHIEVEMENTS[a].nama}</div>
                <div className="text-xs text-mori-100/70">{ACHIEVEMENTS[a].syarat}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => enterWorld("alun-alun")} className="flex items-center justify-center gap-2 rounded-xl bg-arka-500 py-3 font-bold text-sogan-950 hover:bg-arka-400">
          <Icon name="gapura" />
          Alun-Alun
        </button>
        <button type="button" onClick={() => enterWorld(world)} className="flex items-center justify-center gap-2 rounded-xl border-2 border-arka-500 py-3 font-bold text-arka-500 hover:bg-sogan-950">
          <Icon name="ulang" />
          Main lagi
        </button>
      </div>
    </Card>
  );
}

/** Ringkasan + kode hasil untuk dikirim ke guru (chat/WhatsApp). Laporan juga sudah tersimpan di perangkat ini. */
function SalinHasil() {
  const laporan = useGameStore((s) => s.laporan);
  const [status, setStatus] = useState<"siap" | "tersalin" | "manual">("siap");
  if (!laporan) return null;
  const teks = ringkasanTeks(laporan);
  const salin = async () => {
    try {
      await navigator.clipboard.writeText(teks);
      setStatus("tersalin");
    } catch {
      setStatus("manual"); // clipboard bisa diblokir: tampilkan teks untuk disalin sendiri
    }
  };
  return (
    <div className="mt-4 rounded-xl border border-arka-500/30 bg-sogan-950/50 p-3 text-left">
      <p className="text-xs text-mori-100/70">
        Paket: <span className="text-mori-50">{laporan.paket}</span> · atas nama <span className="text-mori-50">{laporan.nama}</span>
      </p>
      <button type="button" onClick={salin} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-kayu-700 py-2 text-sm font-semibold text-mori-50 hover:bg-kayu-600" data-testid="salin-hasil">
        <Icon name={status === "tersalin" ? "benar" : "salin"} size={18} />
        {status === "tersalin" ? "Tersalin. Tempel ke chat guru." : "Salin hasil untuk guru"}
      </button>
      {status === "manual" && <textarea readOnly value={teks} className="mt-2 h-24 w-full rounded-md bg-mori-50 p-2 text-xs text-sogan-950" onFocus={(e) => e.currentTarget.select()} />}
    </div>
  );
}

/** Layar hasil mode kelas: peringkat & poin resmi dari server + papan 5 besar. */
function HasilKelas() {
  const hasil = useGameStore((s) => s.hasilKelas);
  const kelas = useGameStore((s) => s.kelas);
  const run = useGameStore((s) => s.run);
  if (!hasil) return null;
  return (
    <Card label="Hasil kelas">
      <Icon name={hasil.waktuHabis ? "jam" : "piala"} size={40} className="mx-auto text-arka-500" />
      <p className="mt-2 text-xs tracking-[0.2em] text-mori-100/70">{hasil.waktuHabis ? "KELAS BERAKHIR" : "PENJAGA CANDI DIKALAHKAN"}</p>
      <h2 className="kilau-arka mt-1 font-judul text-3xl">{hasil.waktuHabis ? "Terima kasih sudah berjuang" : hasil.rank > 0 ? `Selesai urutan ke-${hasil.rank}` : "Selesai"}</h2>
      <dl className="mt-5 grid grid-cols-3 gap-2 text-sm" data-testid="hasil-kelas">
        <Stat label="Poin" value={String(kelas?.score && kelas.score > hasil.score ? kelas.score : hasil.score)} />
        <Stat label="Bonus finis" value={hasil.bonus > 0 ? `+${hasil.bonus}` : "-"} />
        <Stat label="Benar sekali coba" value={`${run.firstTry}/${run.answered}`} />
      </dl>
      {kelas && kelas.top.length > 0 && (
        <ol className="mt-4 grid gap-1 text-left text-sm">
          {kelas.top.map((p, i) => (
            <li key={`${p.nickname}${i}`} className={`flex items-center gap-3 rounded-lg px-3 py-1.5 ${p.me ? "border border-arka-500 bg-sogan-900" : "bg-sogan-950/50"}`}>
              <span className="w-5 font-bold text-arka-500">{i + 1}</span>
              <span className="flex-1 truncate text-mori-50">{p.nickname}</span>
              <span className="font-semibold text-mori-50">{p.score}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-sm text-mori-100/75">Lihat papan peringkat lengkap di layar guru.</p>
      <Link href="/" className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-arka-500 py-3 font-bold text-sogan-950 hover:bg-arka-400">
        <Icon name="rumah" />
        Menu utama
      </Link>
    </Card>
  );
}

/** Token kelas tidak berlaku lagi (dikeluarkan guru atau data kelas dihapus). */
export function SesiBerakhir({ pesan }: { pesan: string }) {
  return (
    <Card label="Sesi kelas berakhir">
      <Icon name="salah" size={36} className="mx-auto text-arka-500" />
      <p className="mt-3 text-mori-50">{pesan}</p>
      <Link href="/" className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-arka-500 py-3 font-bold text-sogan-950 hover:bg-arka-400">
        <Icon name="rumah" />
        Menu utama
      </Link>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-sogan-950/60 p-3">
      <dt className="text-xs text-mori-100/70">{label}</dt>
      <dd className="mt-0.5 text-xl font-bold text-mori-50">{value}</dd>
    </div>
  );
}
