"use client";

// Ruang Guru (fitur Produktivitas): masuk, tulis kuis sekali, buka kelas live
// dengan PIN, lalu pantau dari layar monitor. Kuis tersimpan di akun guru dan
// bisa dipakai ulang untuk banyak kelas.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BatikPattern } from "@/components/ui/BatikPattern";
import { Icon } from "@/components/ui/Icon";
import { type KuisRingkas, type RoomRingkas, bukaKelas, daftarKuis, daftarRoom, hapusKuis, keluarGuru, masukGuru, simpanKuis, soalKuis, useSesiGuru } from "@/lib/guru";
import { MAX_SOAL, MIN_SOAL, PAKET_BAWAAN, namaTantangan, paketKeTeks, parsePaketTeks, urutanSoal } from "@/lib/paket";
import { pesanGalat, supabase } from "@/lib/supabase";

export default function RuangGuru() {
  const sesi = useSesiGuru();
  return (
    <main className="relative min-h-dvh overflow-hidden px-4 py-8">
      <BatikPattern motif="kawung" color="#E8A83A" opacity={0.05} />
      <div className="relative mx-auto max-w-5xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.2em] text-mori-100/70">ARKAQUEST</p>
            <h1 className="kilau-arka font-judul text-4xl">Ruang Guru</h1>
            <p className="mt-1 max-w-xl text-sm text-mori-100/80">
              Tulis kuis sekali, buka kelas dengan PIN, dan pantau poin seluruh siswa secara langsung di layar proyektor. Penilaian dan rekap berjalan otomatis.
            </p>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/guru/latihan" className="text-mori-100/80 hover:text-arka-500">
              Paket Latihan (tanpa akun)
            </Link>
            <Link href="/" className="flex items-center gap-1.5 text-mori-100/80 hover:text-arka-500">
              <Icon name="rumah" size={18} />
              Menu utama
            </Link>
          </nav>
        </header>

        {!supabase ? (
          <p className="panel-sogan p-4 text-mori-100">
            Server kelas belum dikonfigurasi pada deployment ini. Gunakan <Link href="/guru/latihan" className="text-arka-500 underline">Paket Latihan</Link>.
          </p>
        ) : sesi === undefined ? (
          <p className="text-mori-100/70">Memeriksa sesi...</p>
        ) : sesi === null ? (
          <FormMasuk />
        ) : (
          <Dasbor email={sesi.user.email ?? ""} />
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

function FormMasuk() {
  const [daftar, setDaftar] = useState(false);
  const [email, setEmail] = useState("");
  const [sandi, setSandi] = useState("");
  const [status, setStatus] = useState<{ sibuk: boolean; galat: string | null }>({ sibuk: false, galat: null });

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({ sibuk: true, galat: null });
    try {
      await masukGuru(email.trim(), sandi, daftar);
    } catch (err) {
      setStatus({ sibuk: false, galat: pesanGalat(err) });
    }
  };

  const input = "w-full rounded-lg bg-mori-50 px-3 py-2.5 text-sogan-950";
  return (
    <form onSubmit={kirim} className="panel-sogan mx-auto max-w-sm p-5" aria-label="Masuk guru">
      <h2 className="font-judul text-2xl text-arka-500">{daftar ? "Daftar akun guru" : "Masuk sebagai guru"}</h2>
      <p className="mt-1 text-xs text-mori-100/70">Siswa tidak perlu akun: mereka cukup memasukkan PIN kelas.</p>
      <label className="mt-4 block text-sm text-mori-100">
        Email
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={`mt-1 ${input}`} autoComplete="email" data-testid="email" />
      </label>
      <label className="mt-3 block text-sm text-mori-100">
        Kata sandi
        <input
          type="password"
          required
          minLength={6}
          value={sandi}
          onChange={(e) => setSandi(e.target.value)}
          className={`mt-1 ${input}`}
          autoComplete={daftar ? "new-password" : "current-password"}
          data-testid="sandi"
        />
      </label>
      {status.galat && (
        <p className="mt-3 text-sm text-[#E5989B]" role="alert">
          {status.galat}
        </p>
      )}
      <button type="submit" disabled={status.sibuk} className="mt-4 w-full rounded-xl bg-arka-500 py-3 font-bold text-sogan-950 hover:bg-arka-400 disabled:opacity-60">
        {status.sibuk ? "Memproses..." : daftar ? "Daftar" : "Masuk"}
      </button>
      <button type="button" onClick={() => setDaftar(!daftar)} className="mt-3 w-full text-sm text-mori-100/75 hover:text-arka-500">
        {daftar ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar gratis"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------

type Edit = { id: string | null; teks: string };
const DURASI = [10, 15, 20, 30];

function Dasbor({ email }: { email: string }) {
  const router = useRouter();
  const [kuis, setKuis] = useState<KuisRingkas[] | null>(null);
  const [rooms, setRooms] = useState<RoomRingkas[]>([]);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [durasi, setDurasi] = useState(15);
  const [pesan, setPesan] = useState<string | null>(null);

  const muat = useCallback(async () => {
    try {
      const [k, r] = await Promise.all([daftarKuis(), daftarRoom()]);
      setKuis(k);
      setRooms(r);
    } catch (e) {
      setPesan(pesanGalat(e));
    }
  }, []);
  useEffect(() => {
    // Data awal dimuat setelah komponen tampil; setState terjadi di dalam promise.
    void Promise.resolve().then(muat);
  }, [muat]);

  const ubah = async (k: KuisRingkas) => {
    try {
      const soal = await soalKuis(k.id);
      const bank = Object.fromEntries(soal.map((s) => [s.id, s]));
      const ids = soal.map((s) => s.id);
      const paket = { judul: k.title, bawaan: false, bank, tantangan: { gerbangKeberanian: ids[0], simpangTiga: ids[1], jembatan: [ids[2], ids[3]], gerbangKejujuran: ids[4], penjaga: ids.slice(5) } };
      setEdit({ id: k.id, teks: paketKeTeks(paket) });
    } catch (e) {
      setPesan(pesanGalat(e));
    }
  };

  const buka = async (k: KuisRingkas) => {
    setPesan(null);
    try {
      const room = await bukaKelas(k.id, durasi);
      router.push(`/guru/kelas?id=${room.id}`);
    } catch (e) {
      setPesan(pesanGalat(e));
    }
  };

  const hapus = async (k: KuisRingkas) => {
    if (!window.confirm(`Hapus kuis "${k.title}"?`)) return;
    try {
      await hapusKuis(k.id);
      await muat();
    } catch (e) {
      setPesan(pesanGalat(e));
    }
  };

  if (edit) return <EditorKuis awal={edit} selesai={() => (setEdit(null), void muat())} />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section className="panel-sogan p-4" aria-label="Kuis saya">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
            <Icon name="buku" />
            Kuis Saya
          </h2>
          <div className="flex gap-2">
            <button type="button" onClick={() => setEdit({ id: null, teks: paketKeTeks(PAKET_BAWAAN).replace("(bawaan)", "").trim() })} className="rounded-lg border border-arka-500/60 px-3 py-1.5 text-sm text-mori-50 hover:bg-sogan-950">
              Dari contoh Pahlawan
            </button>
            <button type="button" onClick={() => setEdit({ id: null, teks: "Judul: \n\n" })} className="flex items-center gap-1.5 rounded-lg bg-arka-500 px-3 py-1.5 text-sm font-bold text-sogan-950 hover:bg-arka-400" data-testid="kuis-baru">
              <Icon name="pena" size={16} />
              Kuis baru
            </button>
          </div>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm text-mori-100/80">
          <Icon name="jam" size={16} className="text-arka-500" />
          Durasi kelas
          <select value={durasi} onChange={(e) => setDurasi(Number(e.target.value))} className="rounded-md bg-sogan-950 px-2 py-1 text-mori-50">
            {DURASI.map((d) => (
              <option key={d} value={d}>
                {d} menit
              </option>
            ))}
          </select>
        </label>

        {kuis === null ? (
          <p className="mt-4 text-sm text-mori-100/70">Memuat kuis...</p>
        ) : kuis.length === 0 ? (
          <p className="mt-4 text-sm text-mori-100/75">Belum ada kuis. Buat dari nol, atau mulai dari contoh Pahlawan lalu ubah sesuai materi kelasmu.</p>
        ) : (
          <ul className="mt-4 grid gap-2" data-testid="daftar-kuis">
            {kuis.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-sogan-950/60 p-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-mori-50">{k.title}</div>
                  <div className="text-xs text-mori-100/65">
                    {k.jumlah} soal · diubah {new Date(k.updated_at).toLocaleDateString("id-ID")}
                  </div>
                </div>
                <button type="button" onClick={() => ubah(k)} className="text-sm text-mori-100/80 hover:text-arka-500">
                  Ubah
                </button>
                <button type="button" onClick={() => hapus(k)} className="text-mori-100/50 hover:text-[#E5989B]" aria-label={`Hapus ${k.title}`}>
                  <Icon name="sampah" size={17} />
                </button>
                <button type="button" onClick={() => buka(k)} className="flex items-center gap-1.5 rounded-lg bg-arka-500 px-3 py-2 text-sm font-bold text-sogan-950 hover:bg-arka-400" data-testid="buka-kelas">
                  <Icon name="gapura" size={16} />
                  Buka kelas
                </button>
              </li>
            ))}
          </ul>
        )}
        {pesan && (
          <p className="mt-3 text-sm text-[#E5989B]" role="alert">
            {pesan}
          </p>
        )}
      </section>

      <aside className="grid content-start gap-6">
        <section className="panel-sogan p-4" aria-label="Kelas terakhir">
          <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
            <Icon name="piala" />
            Kelas Terakhir
          </h2>
          {rooms.length === 0 ? (
            <p className="mt-3 text-sm text-mori-100/70">Belum ada kelas.</p>
          ) : (
            <ul className="mt-3 grid gap-1.5 text-sm">
              {rooms.map((r) => (
                <li key={r.id}>
                  <Link href={`/guru/kelas?id=${r.id}`} className="flex items-center gap-3 rounded-lg bg-sogan-950/50 px-3 py-2 hover:bg-sogan-950">
                    <span className="font-mono text-arka-500">{r.pin}</span>
                    <span className="min-w-0 flex-1 truncate text-mori-50">{r.title}</span>
                    <span className="text-xs text-mori-100/60">{r.status === "lobby" ? "menunggu" : r.status === "playing" ? "berjalan" : "selesai"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="flex items-center justify-between text-xs text-mori-100/60">
          <span className="truncate">Masuk sebagai {email}</span>
          <button type="button" onClick={() => void keluarGuru()} className="hover:text-arka-500">
            Keluar
          </button>
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------

function EditorKuis({ awal, selesai }: { awal: Edit; selesai: () => void }) {
  const [teks, setTeks] = useState(awal.teks);
  const [status, setStatus] = useState<{ sibuk: boolean; galat: string | null }>({ sibuk: false, galat: null });
  const hasil = useMemo(() => parsePaketTeks(teks), [teks]);

  const simpan = async () => {
    if (!hasil.ok) return;
    setStatus({ sibuk: true, galat: null });
    try {
      await simpanKuis(awal.id, hasil.paket.judul, urutanSoal(hasil.paket));
      selesai();
    } catch (e) {
      setStatus({ sibuk: false, galat: pesanGalat(e) });
    }
  };

  return (
    <section className="panel-sogan p-4" aria-label="Editor kuis">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-judul text-2xl text-arka-500">
          <Icon name="pena" />
          {awal.id ? "Ubah kuis" : "Kuis baru"}
        </h2>
        <button type="button" onClick={selesai} className="text-sm text-mori-100/75 hover:text-arka-500">
          Batal
        </button>
      </div>
      <p className="mt-1 text-xs text-mori-100/75">
        Baris pertama: <b>Judul:</b>. Tiap soal: pertanyaan, lalu tepat 3 pilihan; tanda <b>*</b> di depan jawaban benar; baris <b>Fakta:</b> opsional. Pisahkan soal dengan
        baris kosong. {MIN_SOAL}–{MAX_SOAL} soal.
      </p>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <textarea
          value={teks}
          onChange={(e) => setTeks(e.target.value)}
          spellCheck={false}
          className="h-[28rem] w-full resize-y rounded-lg bg-mori-50 p-3 font-mono text-sm leading-relaxed text-sogan-950 focus:outline-2 focus:outline-arka-500"
          aria-label="Teks kuis"
          data-testid="editor-kuis"
        />
        <div>
          {hasil.ok ? (
            <div className="rounded-lg border border-pisang-700/60 bg-pisang-700/15 p-3 text-sm" data-testid="pratinjau">
              <p className="flex items-center gap-2 font-semibold text-mori-50">
                <Icon name="benar" size={18} className="text-[#74C69D]" />
                {urutanSoal(hasil.paket).length} soal siap
              </p>
              <p className="mt-1 text-xs text-mori-100/70">Begini soal ditempatkan di petualangan:</p>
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
            <ul className="grid gap-1 rounded-lg border border-terakota-700/70 bg-terakota-700/15 p-3 text-sm text-mori-50" data-testid="galat">
              {hasil.errors.slice(0, 8).map((e) => (
                <li key={e} className="flex gap-2">
                  <Icon name="salah" size={16} className="mt-0.5 shrink-0 text-[#E5989B]" />
                  {e}
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            disabled={!hasil.ok || status.sibuk}
            onClick={simpan}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-arka-500 py-3 font-bold text-sogan-950 hover:bg-arka-400 disabled:opacity-50"
            data-testid="simpan-kuis"
          >
            <Icon name="benar" size={18} />
            {status.sibuk ? "Menyimpan..." : "Simpan kuis"}
          </button>
          {status.galat && (
            <p className="mt-2 text-sm text-[#E5989B]" role="alert">
              {status.galat}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
