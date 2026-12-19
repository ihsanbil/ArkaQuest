"use client";

// Monitor kelas live untuk layar proyektor: /guru/kelas?id=<room>.
// Data diambil dengan polling RPC room_monitor tiap 3 detik (bukan Realtime,
// hemat kuota paket gratis). Tiga keadaan:
//   lobi     → PIN besar + daftar siswa yang sudah bergabung + tombol Mulai
//   berjalan → papan peringkat + peta kelas (posisi siswa di Pulau Arka) +
//              kabar serangan monster + statistik per soal
//   selesai  → podium + rekap + unduh CSV

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BatikPattern } from "@/components/ui/BatikPattern";
import { Icon } from "@/components/ui/Icon";
import { PetaPulauDasar, VIEWBOX_PULAU } from "@/components/ui/PetaPulau";
import { type DataMonitor, type SeranganMonitor, type SiswaMonitor, csvMonitor, monitor, posisiSiswa, unduhTeks, useSesiGuru } from "@/lib/guru";
import { pesanGalat } from "@/lib/supabase";

const POLL_MS = 3000;

export default function MonitorKelas() {
  const sesi = useSesiGuru();
  const [roomId] = useState(() => new URLSearchParams(window.location.search).get("id"));
  if (sesi === undefined) return <p className="p-8 text-mori-100/70">Memeriksa sesi...</p>;
  if (!sesi || !roomId)
    return (
      <p className="p-8 text-mori-100">
        Masuk dulu di <Link href="/guru" className="text-arka-500 underline">Ruang Guru</Link>.
      </p>
    );
  return <Monitor roomId={roomId} />;
}

function Monitor({ roomId }: { roomId: string }) {
  const [data, setData] = useState<DataMonitor | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [offset, setOffset] = useState(0); // selisih jam lokal - jam server
  const [sibuk, setSibuk] = useState(false);

  const tarik = useCallback(async () => {
    try {
      const d = await monitor.ambil(roomId);
      setOffset(Date.now() - Date.parse(d.server_now));
      setData(d);
      setGalat(null);
    } catch (e) {
      setGalat(pesanGalat(e));
    }
  }, [roomId]);

  useEffect(() => {
    void Promise.resolve().then(tarik);
    const t = setInterval(() => void tarik(), POLL_MS);
    return () => clearInterval(t);
  }, [tarik]);

  /** Jalankan aksi guru lalu segarkan data segera (tanpa menunggu polling). */
  const aksi = async (f: () => Promise<unknown>) => {
    setSibuk(true);
    try {
      await f();
      await tarik();
    } catch (e) {
      setGalat(pesanGalat(e));
    } finally {
      setSibuk(false);
    }
  };

  if (!data) return <p className="p-8 text-mori-100/70">{galat ?? "Memuat kelas..."}</p>;
  const { room } = data;

  return (
    <main className="relative min-h-dvh overflow-hidden px-5 py-5">
      <BatikPattern motif="kawung" color="#D4AF37" opacity={0.04} />
      <div className="relative mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center gap-4">
          <Link href="/guru" className="text-mori-100/70 hover:text-arka-500" aria-label="Kembali ke Ruang Guru">
            <Icon name="rumah" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs tracking-[0.2em] text-mori-100/60">KELAS LIVE · {data.players.length} SISWA</p>
            <h1 className="kilau-arka truncate font-judul text-3xl">{room.title}</h1>
          </div>
          {room.status !== "lobby" && (
            <div className="rounded-xl bg-sogan-900 px-4 py-2 text-center">
              <div className="text-[11px] text-mori-100/60">PIN</div>
              <div className="font-judul text-2xl tracking-widest text-arka-500">{room.pin}</div>
            </div>
          )}
          {room.status === "playing" && <SisaWaktu mulai={room.started_at} selesai={room.ends_at} offset={offset} />}
          <Kontrol data={data} sibuk={sibuk} aksi={aksi} />
        </header>
        {galat && (
          <p className="mt-2 text-sm text-[#E5989B]" role="alert">
            {galat}
          </p>
        )}

        {room.status === "lobby" ? <Lobi data={data} aksi={aksi} /> : room.status === "playing" ? <Berjalan data={data} aksi={aksi} /> : <Selesai data={data} />}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

function Kontrol({ data, sibuk, aksi }: { data: DataMonitor; sibuk: boolean; aksi: (f: () => Promise<unknown>) => void }) {
  const { room } = data;
  const tombol = "flex items-center gap-2 rounded-xl px-4 py-2.5 font-bold disabled:opacity-50";
  const layarPenuh = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  return (
    <div className="flex flex-wrap gap-2">
      {room.status !== "finished" && (
        <button type="button" disabled={sibuk} onClick={() => aksi(() => monitor.kunci(room.id, !room.is_locked))} className={`${tombol} border-2 border-arka-500/60 text-mori-50 hover:bg-sogan-900`}>
          {room.is_locked ? "Buka kunci" : "Kunci kelas"}
        </button>
      )}
      {room.status !== "finished" && (
        <button
          type="button"
          disabled={sibuk}
          onClick={() => aksi(() => monitor.serangan(room.id, !room.attacks_enabled))}
          className={`${tombol} border-2 ${room.attacks_enabled ? "border-arka-500/60 text-mori-50" : "border-mori-100/30 text-mori-100/60"} hover:bg-sogan-900`}
          title="Siswa boleh mengirim monster ke teman yang poinnya lebih tinggi"
          aria-pressed={room.attacks_enabled}
          data-testid="sakelar-serangan"
        >
          <Icon name="taring" />
          {room.attacks_enabled ? "Serangan teman aktif" : "Serangan teman mati"}
        </button>
      )}
      {room.status === "lobby" && (
        <button type="button" disabled={sibuk || data.players.length === 0} onClick={() => aksi(() => monitor.mulai(room.id))} className={`${tombol} bg-arka-500 text-lg text-sogan-950 hover:bg-arka-400`} data-testid="mulai-kelas">
          <Icon name="gapura" />
          Mulai
        </button>
      )}
      {room.status === "playing" && (
        <button
          type="button"
          disabled={sibuk}
          onClick={() => window.confirm("Akhiri kelas sekarang? Siswa yang belum selesai berhenti dengan poin terakhirnya.") && aksi(() => monitor.akhiri(room.id))}
          className={`${tombol} bg-terakota-700 text-mori-50 hover:brightness-110`}
          data-testid="akhiri-kelas"
        >
          Akhiri
        </button>
      )}
      {room.status === "finished" && (
        <button type="button" onClick={() => unduhTeks(`rekap-${room.title}-${room.pin}.csv`, csvMonitor(data))} className={`${tombol} bg-arka-500 text-sogan-950 hover:bg-arka-400`} data-testid="unduh-csv">
          <Icon name="unduh" />
          Unduh CSV
        </button>
      )}
      <button type="button" onClick={layarPenuh} className={`${tombol} text-mori-100/70 hover:text-arka-500`} aria-label="Layar penuh">
        <Icon name="geser" />
      </button>
    </div>
  );
}

function SisaWaktu({ mulai, selesai, offset }: { mulai: string | null; selesai: string | null; offset: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const awal = mulai ? Date.parse(mulai) + offset : 0;
  const akhir = selesai ? Date.parse(selesai) + offset : 0;
  const hitung = Math.ceil((awal - now) / 1000);
  const sisa = Math.max(0, Math.ceil((akhir - now) / 1000));
  return (
    <div className="rounded-xl bg-sogan-900 px-4 py-2 text-center" data-testid="sisa-waktu">
      <div className="text-[11px] text-mori-100/60">{hitung > 0 ? "Berangkat dalam" : "Sisa waktu"}</div>
      <div className="flex items-center gap-1.5 font-judul text-2xl text-mori-50">
        <Icon name="jam" size={18} className="text-arka-500" />
        {hitung > 0 ? hitung : `${Math.floor(sisa / 60)}:${String(sisa % 60).padStart(2, "0")}`}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Lobi({ data, aksi }: { data: DataMonitor; aksi: (f: () => Promise<unknown>) => void }) {
  const alamat = typeof window !== "undefined" ? window.location.host : "";
  return (
    <section className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.2fr]" aria-label="Lobi">
      <div className="panel-sogan p-8 text-center">
        <p className="text-mori-100/80">Buka</p>
        <p className="font-judul text-3xl text-mori-50">{alamat}</p>
        <p className="mt-6 text-mori-100/80">lalu masukkan PIN</p>
        <p className="kilau-arka font-judul text-8xl tracking-[0.15em]" data-testid="pin-besar">
          {data.room.pin}
        </p>
        <p className="mt-6 text-sm text-mori-100/70">
          {data.room.question_count} soal · {Math.round(data.room.duration_s / 60)} menit · {data.room.is_locked ? "kelas dikunci" : "siswa boleh bergabung"}
        </p>
      </div>
      <div>
        <p className="text-lg text-mori-100">
          <b className="text-3xl text-arka-500">{data.players.length}</b> siswa sudah di Alun-Alun
        </p>
        {data.players.length === 0 ? (
          <p className="mt-4 text-mori-100/60">Menunggu siswa bergabung...</p>
        ) : (
          <ul className="mt-4 flex flex-wrap gap-2" data-testid="lobi-siswa">
            {data.players.map((p) => (
              <li key={p.id} className="group flex items-center gap-2 rounded-full bg-sogan-900 py-1.5 pl-4 pr-2 text-lg text-mori-50">
                {p.nickname}
                <button type="button" onClick={() => aksi(() => monitor.keluarkan(p.id))} className="rounded-full p-1 text-mori-100/30 hover:text-[#E5989B]" aria-label={`Keluarkan ${p.nickname}`}>
                  <Icon name="salah" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Berjalan({ data, aksi }: { data: DataMonitor; aksi: (f: () => Promise<unknown>) => void }) {
  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-[1.3fr_1fr]">
      <PapanPeringkat data={data} aksi={aksi} />
      <div className="grid content-start gap-6">
        <PetaKelas data={data} />
        <KabarSerangan list={data.attacks} />
      </div>
      <div className="xl:col-span-2">
        <StatistikSoal data={data} />
      </div>
    </div>
  );
}

/**
 * Posisi seluruh siswa di Pulau Arka (dari polling siswa ±3 detik). Titik
 * berpindah halus (transisi CSS 3 detik) supaya terlihat "berjalan" di proyektor.
 */
function PetaKelas({ data }: { data: DataMonitor }) {
  const terlihat = data.players.filter((p) => p.x !== null && p.z !== null);
  return (
    <section className="panel-sogan p-4" aria-label="Peta kelas">
      <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
        <Icon name="gapura" />
        Peta Pulau Arka
        <span className="ml-auto text-sm text-mori-100/60">{terlihat.length} siswa di pulau</span>
      </h2>
      <svg viewBox={VIEWBOX_PULAU} className="mt-3 block aspect-square w-full rounded-lg" data-testid="peta-kelas">
        <PetaPulauDasar />
        {terlihat.map((p) => {
          const rank = data.players.indexOf(p) + 1;
          return (
            <g key={p.id} style={{ transform: `translate(${p.x}px, ${p.z}px)`, transition: "transform 3s linear" }}>
              <circle r={rank <= 3 ? 4 : 3} fill={rank <= 3 ? "#E2B93B" : "#F5EFE6"} stroke="#2C1A11" strokeWidth={1.2} />
              <text y={-6} textAnchor="middle" fontSize={7} fontWeight={700} fill="#2C1A11" stroke="#F5EFE6" strokeWidth={2} paintOrder="stroke">
                {p.nickname}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}

/** Kabar serangan monster antar siswa: siapa menyerang siapa dan hasilnya. */
function KabarSerangan({ list }: { list: SeranganMonitor[] }) {
  const hasil: Record<SeranganMonitor["status"], { ikon: "taring" | "tameng" | "benar" | "jam" | "salah"; teks: (s: SeranganMonitor) => string; warna: string }> = {
    pending: { ikon: "jam", teks: () => "sedang mengejar", warna: "text-arka-400" },
    hit: { ikon: "taring", teks: (s) => `kena, ${s.points} poin pindah`, warna: "text-[#E5989B]" },
    blocked: { ikon: "benar", teks: () => "ditangkis", warna: "text-[#74C69D]" },
    shielded: { ikon: "tameng", teks: () => "ditahan tameng", warna: "text-[#74C69D]" },
    fizzled: { ikon: "salah", teks: () => "batal", warna: "text-mori-100/50" },
  };
  return (
    <section className="panel-sogan p-4" aria-label="Kabar serangan">
      <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
        <Icon name="taring" />
        Kabar Serangan
      </h2>
      {list.length === 0 ? (
        <p className="mt-2 text-sm text-mori-100/60">Belum ada monster yang dikirim.</p>
      ) : (
        <ul className="mt-2 grid gap-1" data-testid="kabar-serangan">
          {list.slice(0, 6).map((s) => {
            const h = hasil[s.status];
            return (
              <li key={s.id} className="flex items-center gap-2 rounded-lg bg-sogan-950/55 px-2.5 py-1.5 text-sm">
                <Icon name={h.ikon} size={16} className={h.warna} />
                <span className="font-semibold text-mori-50">{s.attacker}</span>
                <span className="text-mori-100/50">ke</span>
                <span className="font-semibold text-mori-50">{s.target}</span>
                <span className={`ml-auto text-xs ${h.warna}`}>{h.teks(s)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Peringkat poin live + progres tiap siswa (tantangan yang sedang dikerjakan). */
function PapanPeringkat({ data, aksi }: { data: DataMonitor; aksi?: (f: () => Promise<unknown>) => void }) {
  const n = data.room.question_count;
  const sekarang = Date.parse(data.server_now);
  // Animasi naik/turun: bandingkan peringkat dengan polling sebelumnya.
  const sebelum = useRef(new Map<string, number>());
  const [naik, setNaik] = useState<Set<string>>(new Set());
  useEffect(() => {
    const baru = new Set<string>();
    data.players.forEach((p, i) => {
      const lama = sebelum.current.get(p.id);
      if (lama !== undefined && i < lama) baru.add(p.id);
      sebelum.current.set(p.id, i);
    });
    void Promise.resolve().then(() => setNaik(baru));
  }, [data.players]);

  return (
    <section className="panel-sogan p-4" aria-label="Papan peringkat">
      <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
        <Icon name="piala" />
        Papan Peringkat
      </h2>
      <ol className="mt-3 grid gap-1.5" data-testid="papan-peringkat">
        {data.players.map((p, i) => (
          <BarisSiswa key={p.id} p={p} rank={i + 1} n={n} naik={naik.has(p.id)} offline={sekarang - Date.parse(p.last_seen) > 12000 && !p.finished_at} aksi={aksi} />
        ))}
      </ol>
      {data.players.length === 0 && <p className="mt-3 text-mori-100/60">Belum ada siswa.</p>}
    </section>
  );
}

function BarisSiswa({ p, rank, n, naik, offline, aksi }: { p: SiswaMonitor; rank: number; n: number; naik: boolean; offline: boolean; aksi?: (f: () => Promise<unknown>) => void }) {
  return (
    <li className={`grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-xl px-3 py-2 transition-colors duration-700 ${naik ? "bg-pisang-700/40" : "bg-sogan-950/55"}`}>
      <span className={`text-center font-judul text-xl ${rank <= 3 ? "text-arka-500" : "text-mori-100/70"}`}>{rank}</span>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate text-lg font-semibold text-mori-50">{p.nickname}</span>
          {p.finish_rank && (
            <span className="flex items-center gap-1 rounded-full bg-arka-500 px-2 text-xs font-bold text-sogan-950">
              <Icon name="benar" size={12} />
              finis ke-{p.finish_rank}
            </span>
          )}
          {offline && <span className="text-xs text-mori-100/50">(terputus)</span>}
          {p.energy > 0 && (
            <span className="flex items-center gap-0.5 text-xs text-arka-500" title="Energi skill">
              <Icon name="kilat" size={13} />
              {p.energy}
            </span>
          )}
          {p.streak >= 3 && (
            <span className="flex items-center gap-0.5 text-xs text-arka-400" title="Benar beruntun">
              <Icon name="api" size={13} />
              {p.streak}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-center gap-2 text-xs text-mori-100/70">
          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-sogan-900">
            <div className="h-full rounded-full bg-arka-500 transition-[width] duration-700" style={{ width: `${(p.solved / n) * 100}%` }} />
          </div>
          <span>
            {p.solved}/{n} · {posisiSiswa(p.solved, n, !!p.finished_at)} · salah {p.wrong}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-judul text-2xl text-mori-50 tabular-nums">{p.score}</span>
        {aksi && !p.finished_at && (
          <button
            type="button"
            onClick={() => window.confirm(`Keluarkan ${p.nickname} dari kelas?`) && aksi(() => monitor.keluarkan(p.id))}
            className="p-1 text-mori-100/25 hover:text-[#E5989B]"
            aria-label={`Keluarkan ${p.nickname}`}
          >
            <Icon name="salah" size={14} />
          </button>
        )}
      </div>
    </li>
  );
}

/** Persentase benar pada percobaan pertama per soal: bahan guru membahas materi. */
function StatistikSoal({ data }: { data: DataMonitor }) {
  const huruf = ["A", "B", "C"];
  return (
    <section className="panel-sogan p-4" aria-label="Statistik soal">
      <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
        <Icon name="buku" />
        Statistik Soal
      </h2>
      <ol className="mt-3 grid gap-2" data-testid="statistik-soal">
        {data.questions.map((q) => {
          const pct = q.answered ? Math.round((q.first_try / q.answered) * 100) : null;
          const total = q.choice_counts.reduce((a, b) => a + b, 0);
          return (
            <li key={q.position} className="rounded-lg bg-sogan-950/55 p-2.5">
              <div className="flex items-start gap-2 text-sm">
                <span className="w-6 shrink-0 text-mori-100/60">{q.position + 1}.</span>
                <span className="flex-1 text-mori-50">{q.prompt}</span>
                <span className={`shrink-0 font-bold ${pct === null ? "text-mori-100/40" : pct >= 70 ? "text-[#74C69D]" : pct >= 40 ? "text-arka-400" : "text-[#E5989B]"}`}>{pct === null ? "-" : `${pct}%`}</span>
              </div>
              {total > 0 && (
                <div className="mt-1.5 grid grid-cols-3 gap-1 pl-8 text-[11px]">
                  {q.choices.map((c, i) => (
                    <div key={i} className={`truncate rounded px-1.5 py-0.5 ${i === q.correct_index ? "bg-pisang-700/50 text-mori-50" : "bg-sogan-900 text-mori-100/70"}`} title={c}>
                      {huruf[i]} {c} · {q.choice_counts[i]}
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Selesai({ data }: { data: DataMonitor }) {
  const [a, b, c] = data.players;
  const podium = [b, a, c]; // urutan tampil: 2 · 1 · 3
  const tinggi = ["h-28", "h-40", "h-20"];
  const nomor = [2, 1, 3];
  return (
    <div className="mt-6 grid gap-6">
      <section className="panel-sogan p-6" aria-label="Podium">
        <h2 className="text-center font-judul text-3xl text-arka-500">Kelas selesai</h2>
        <div className="mx-auto mt-6 grid max-w-2xl grid-cols-3 items-end gap-4" data-testid="podium">
          {podium.map((p, i) => (
            <div key={i} className={`text-center ${p ? "" : "opacity-30"}`}>
              {p && (
                <>
                  <div className="truncate text-xl font-semibold text-mori-50">{p.nickname}</div>
                  <div className="font-judul text-2xl text-arka-500">{p.score}</div>
                </>
              )}
              <div className={`mt-2 grid place-items-start justify-center rounded-t-xl pt-2 ${tinggi[i]} ${nomor[i] === 1 ? "bg-arka-500 text-sogan-950" : "bg-kayu-700 text-mori-50"}`}>
                <span className="font-judul text-4xl">{nomor[i]}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <PapanPeringkat data={data} />
        <StatistikSoal data={data} />
      </div>
    </div>
  );
}
