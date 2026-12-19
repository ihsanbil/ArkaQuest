"use client";

// Paket Latihan (tanpa akun, tanpa server): untuk tugas mandiri di rumah
// atau saat internet sekolah tidak bisa diandalkan. Kelas live ada di /guru.
// 1. Tulis/tempel soal → langsung divalidasi dan dipetakan ke tantangan petualangan.
// 2. Pasang di perangkat ini atau bagikan sebagai tautan ke siswa.
// 3. Kumpulkan hasil: otomatis (perangkat sama) atau tempel kode hasil dari siswa.
// 4. Rekap per siswa + analisis soal tersulit, unduh CSV untuk Excel/Sheets.
//
// Dimuat hanya di browser (lihat app/guru/page.tsx), jadi aman membaca
// localStorage langsung saat inisialisasi state.

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { BatikPattern } from "@/components/ui/BatikPattern";
import { Icon, type IconName } from "@/components/ui/Icon";
import { type Laporan, LAPORAN_KOSONG, bacaKodeHasil, benarSekali, daftarLaporan, keCsv } from "@/lib/laporan";
import { MAX_SOAL, MIN_SOAL, PAKET_BAWAAN, kodePaket, namaTantangan, paketAktif, paketKeTeks, parsePaketTeks, urutanSoal } from "@/lib/paket";

const CONTOH = `Judul: Pahlawan Nasional Kelas 4

Siapa yang membacakan teks Proklamasi?
*Ir. Soekarno
Mohammad Hatta
Sutan Sjahrir
Fakta: Proklamasi dibacakan di Jalan Pegangsaan Timur 56, Jakarta.`;

const DRAF_KEY = "arka:draf-guru";

function bacaDraf(): string {
  try {
    return window.localStorage.getItem(DRAF_KEY) ?? paketKeTeks(paketAktif.snapshot());
  } catch {
    return paketKeTeks(PAKET_BAWAAN);
  }
}

export default function LatihanGuru() {
  return (
    <main className="relative min-h-dvh overflow-hidden px-4 py-8">
      <BatikPattern motif="kawung" color="#E8A83A" opacity={0.05} />
      <div className="relative mx-auto max-w-5xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.2em] text-mori-100/70">ARKAQUEST</p>
            <h1 className="kilau-arka font-judul text-4xl">Paket Latihan</h1>
            <p className="mt-1 max-w-xl text-sm text-mori-100/80">
              Untuk tugas mandiri tanpa akun dan tanpa server: bagikan tautan, siswa bermain di Mode Latihan, lalu kirim kode hasil ke guru.
            </p>
          </div>
          <Link href="/guru" className="flex items-center gap-2 text-sm text-mori-100/80 hover:text-arka-500">
            <Icon name="rumah" size={18} />
            Ruang Guru
          </Link>
        </header>
        <Langkah />
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <EditorPaket />
          <Rekap />
        </div>
      </div>
    </main>
  );
}

function Langkah() {
  const langkah: [IconName, string, string][] = [
    ["pena", "Tulis soal", `${MIN_SOAL}–${MAX_SOAL} soal, 3 pilihan`],
    ["tautan", "Bagikan tautan", "siswa langsung bermain"],
    ["salin", "Terima kode hasil", "tempel di rekap"],
    ["unduh", "Unduh CSV", "nilai siap diolah"],
  ];
  return (
    <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {langkah.map(([icon, judul, isi], i) => (
        <li key={judul} className="panel-sogan flex items-center gap-3 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-arka-500/60 text-arka-500">
            <Icon name={icon} size={18} />
          </span>
          <div>
            <div className="text-sm font-semibold text-mori-50">
              {i + 1}. {judul}
            </div>
            <div className="text-xs text-mori-100/65">{isi}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------

function EditorPaket() {
  const [teks, setTeks] = useState(bacaDraf);
  const [pesan, setPesan] = useState<string | null>(null);
  const aktif = useSyncExternalStore(paketAktif.subscribe, paketAktif.snapshot, () => PAKET_BAWAAN);
  const hasil = useMemo(() => parsePaketTeks(teks), [teks]);

  const ubah = (v: string) => {
    setTeks(v);
    setPesan(null);
    try {
      window.localStorage.setItem(DRAF_KEY, v); // draf tidak hilang saat halaman ditutup
    } catch {}
  };

  const pakai = () => {
    if (!hasil.ok) return;
    paketAktif.pakai(hasil.paket);
    setPesan("Paket terpasang di perangkat ini. Siswa yang bermain di sini akan mendapat soal ini.");
  };

  const bagikan = async () => {
    if (!hasil.ok) return;
    const url = `${window.location.origin}/?paket=${kodePaket(hasil.paket)}`;
    try {
      await navigator.clipboard.writeText(url);
      setPesan("Tautan tersalin. Kirim ke grup kelas; siswa yang membukanya langsung memakai paket ini.");
    } catch {
      window.prompt("Salin tautan ini untuk siswa:", url);
    }
  };

  const bawaan = () => {
    paketAktif.pakai(PAKET_BAWAAN);
    ubah(paketKeTeks(PAKET_BAWAAN));
    setPesan("Kembali ke paket bawaan Pahlawan Nasional.");
  };

  return (
    <section className="panel-sogan p-4" aria-label="Editor paket soal">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
          <Icon name="pena" />
          Paket Soal
        </h2>
        <span className="truncate text-xs text-mori-100/70">
          Aktif: <span className="text-mori-50">{aktif.judul}</span>
        </span>
      </div>
      <details className="mt-2 text-xs text-mori-100/75">
        <summary className="cursor-pointer text-mori-100">Cara menulis soal</summary>
        <p className="mt-1">
          Baris pertama tiap soal adalah pertanyaan, disusul tepat 3 pilihan. Beri tanda <b>*</b> di depan jawaban benar. Baris <b>Fakta:</b> (opsional)
          tampil setelah siswa menjawab. Pisahkan soal dengan satu baris kosong.
        </p>
        <pre className="mt-2 whitespace-pre-wrap rounded-md bg-sogan-950/70 p-2 text-mori-100">{CONTOH}</pre>
      </details>
      <textarea
        value={teks}
        onChange={(e) => ubah(e.target.value)}
        spellCheck={false}
        className="mt-3 h-80 w-full resize-y rounded-lg bg-mori-50 p-3 font-mono text-sm leading-relaxed text-sogan-950 focus:outline-2 focus:outline-arka-500"
        aria-label="Teks paket soal"
        data-testid="editor-soal"
      />

      {hasil.ok ? (
        <div className="mt-3 rounded-lg border border-pisang-700/60 bg-pisang-700/15 p-3 text-sm" data-testid="pratinjau">
          <p className="flex items-center gap-2 font-semibold text-mori-50">
            <Icon name="benar" size={18} className="text-[#74C69D]" />
            {urutanSoal(hasil.paket).length} soal siap: &ldquo;{hasil.paket.judul}&rdquo;
          </p>
          <ol className="mt-2 grid gap-1 text-xs text-mori-100/85">
            {urutanSoal(hasil.paket).map((s, i) => (
              <li key={s.id} className="flex gap-2">
                <span className="w-32 shrink-0 text-arka-400">{namaTantangan(i, urutanSoal(hasil.paket).length)}</span>
                <span className="truncate">{s.prompt}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <ul className="mt-3 grid gap-1 rounded-lg border border-terakota-700/70 bg-terakota-700/15 p-3 text-sm text-mori-50" data-testid="galat">
          {hasil.errors.slice(0, 6).map((e) => (
            <li key={e} className="flex gap-2">
              <Icon name="salah" size={16} className="mt-0.5 shrink-0 text-[#E5989B]" />
              {e}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={!hasil.ok} onClick={pakai} className="flex items-center justify-center gap-2 rounded-xl bg-arka-500 py-2.5 font-bold text-sogan-950 hover:bg-arka-400 disabled:opacity-50">
          <Icon name="benar" size={18} />
          Pakai di perangkat ini
        </button>
        <button type="button" disabled={!hasil.ok} onClick={bagikan} className="flex items-center justify-center gap-2 rounded-xl border-2 border-arka-500 py-2.5 font-bold text-arka-500 hover:bg-sogan-950 disabled:opacity-50">
          <Icon name="tautan" size={18} />
          Salin tautan siswa
        </button>
      </div>
      <button type="button" onClick={bawaan} className="mt-2 text-xs text-mori-100/60 underline-offset-2 hover:text-arka-500 hover:underline">
        Kembalikan paket bawaan
      </button>
      {pesan && (
        <p className="mt-2 text-sm text-arka-400" role="status">
          {pesan}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function Rekap() {
  const semua = useSyncExternalStore(daftarLaporan.subscribe, daftarLaporan.snapshot, () => LAPORAN_KOSONG);
  const [filter, setFilter] = useState<string>("semua");
  const [tempel, setTempel] = useState("");
  const [info, setInfo] = useState<string | null>(null);

  const judulPaket = useMemo(() => [...new Set(semua.map((l) => l.paket))], [semua]);
  const daftar = filter === "semua" ? semua : semua.filter((l) => l.paket === filter);

  const impor = () => {
    const { laporan, gagal } = bacaKodeHasil(tempel);
    const baru = laporan.filter((l) => daftarLaporan.tambah(l)).length;
    setInfo(`${baru} hasil ditambahkan${laporan.length - baru ? `, ${laporan.length - baru} sudah ada` : ""}${gagal ? `, ${gagal} kode rusak` : ""}.`);
    setTempel("");
  };

  const unduh = () => {
    const blob = new Blob([keCsv(daftar)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `rekap-arkaquest-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const hapus = () => {
    if (window.confirm("Hapus semua rekap di perangkat ini? Unduh CSV dulu bila perlu.")) daftarLaporan.hapusSemua();
  };

  return (
    <section className="panel-sogan p-4" aria-label="Rekap hasil">
      <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
        <Icon name="piala" />
        Rekap Hasil
      </h2>

      <div className="mt-3 rounded-lg bg-sogan-950/50 p-3">
        <label className="text-xs text-mori-100/75" htmlFor="tempel-kode">
          Tempel pesan hasil dari siswa (boleh banyak sekaligus)
        </label>
        <textarea
          id="tempel-kode"
          value={tempel}
          onChange={(e) => setTempel(e.target.value)}
          placeholder="Kode hasil: ARKA1-..."
          className="mt-1 h-16 w-full rounded-md bg-mori-50 p-2 font-mono text-xs text-sogan-950"
          data-testid="tempel-kode"
        />
        <button type="button" onClick={impor} disabled={!tempel.includes("ARKA1-")} className="mt-1 w-full rounded-lg bg-kayu-700 py-2 text-sm font-semibold text-mori-50 hover:bg-kayu-600 disabled:opacity-50">
          Tambahkan ke rekap
        </button>
        {info && <p className="mt-1 text-xs text-arka-400">{info}</p>}
      </div>

      {semua.length === 0 ? (
        <p className="mt-4 text-sm text-mori-100/70">
          Belum ada hasil. Hasil muncul otomatis saat siswa menyelesaikan petualangan di perangkat ini, atau dari kode hasil yang ditempel di atas.
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-md bg-sogan-950 px-2 py-1.5 text-sm text-mori-50" aria-label="Saring paket">
              <option value="semua">Semua paket ({semua.length})</option>
              {judulPaket.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
            <button type="button" onClick={unduh} className="flex items-center gap-1.5 rounded-md bg-arka-500 px-3 py-1.5 text-sm font-semibold text-sogan-950 hover:bg-arka-400" data-testid="unduh-csv">
              <Icon name="unduh" size={16} />
              Unduh CSV
            </button>
            <button type="button" onClick={hapus} className="ml-auto flex items-center gap-1 text-xs text-mori-100/60 hover:text-[#E5989B]">
              <Icon name="sampah" size={15} />
              Hapus rekap
            </button>
          </div>
          <Ringkasan daftar={daftar} />
          <div className="mt-3 max-h-72 overflow-auto rounded-lg">
            <table className="w-full text-left text-sm" data-testid="tabel-rekap">
              <thead className="sticky top-0 bg-sogan-900 text-xs text-mori-100/70">
                <tr>
                  <th className="px-2 py-1.5 font-normal">Nama</th>
                  <th className="px-2 py-1.5 font-normal">Benar sekali coba</th>
                  <th className="px-2 py-1.5 font-normal">Waktu</th>
                  <th className="px-2 py-1.5 font-normal">Tanggal</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((l) => (
                  <tr key={l.id} className="border-t border-mori-100/10 text-mori-50">
                    <td className="px-2 py-1.5">{l.nama}</td>
                    <td className="px-2 py-1.5">
                      {benarSekali(l)}/{l.soal.length}
                    </td>
                    <td className="px-2 py-1.5">{Math.max(1, Math.round(l.durasi / 60))} mnt</td>
                    <td className="px-2 py-1.5 text-xs text-mori-100/70">{new Date(l.selesai).toLocaleDateString("id-ID")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/** Rata-rata kelas + soal yang paling banyak membuat siswa salah (bahan pengulangan materi). */
function Ringkasan({ daftar }: { daftar: Laporan[] }) {
  if (daftar.length === 0) return null;
  const rata = daftar.reduce((n, l) => n + benarSekali(l) / Math.max(1, l.soal.length), 0) / daftar.length;

  // Kelompokkan per teks pertanyaan: berapa persen siswa salah pada percobaan pertama.
  const perSoal = new Map<string, { salah: number; total: number }>();
  for (const l of daftar)
    for (const [q, n] of l.soal) {
      const v = perSoal.get(q) ?? { salah: 0, total: 0 };
      v.total++;
      if (n !== 1) v.salah++;
      perSoal.set(q, v);
    }
  const tersulit = [...perSoal.entries()]
    .filter(([, v]) => v.salah > 0)
    .sort((a, b) => b[1].salah / b[1].total - a[1].salah / a[1].total)
    .slice(0, 3);

  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-[auto_1fr]">
      <div className="rounded-lg bg-sogan-950/60 p-3 text-center">
        <div className="text-xs text-mori-100/70">Rata-rata benar sekali coba</div>
        <div className="text-2xl font-bold text-arka-500">{Math.round(rata * 100)}%</div>
        <div className="text-xs text-mori-100/60">{daftar.length} siswa</div>
      </div>
      <div className="rounded-lg bg-sogan-950/60 p-3">
        <div className="text-xs text-mori-100/70">Perlu diulang di kelas</div>
        {tersulit.length === 0 ? (
          <p className="mt-1 text-sm text-mori-50">Semua soal dijawab benar pada percobaan pertama.</p>
        ) : (
          <ul className="mt-1 grid gap-1 text-sm">
            {tersulit.map(([q, v]) => (
              <li key={q} className="flex gap-2 text-mori-50">
                <span className="w-10 shrink-0 font-semibold text-[#E5989B]">{Math.round((v.salah / v.total) * 100)}%</span>
                <span className="truncate" title={q}>
                  {q}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
