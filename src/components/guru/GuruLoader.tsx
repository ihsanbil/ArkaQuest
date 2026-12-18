"use client";

// Halaman guru membaca localStorage & sesi login saat inisialisasi,
// jadi hanya dirender di browser (tanpa SSR).
import dynamic from "next/dynamic";

const memuat = () => <p className="p-8 text-center text-mori-100/70">Memuat...</p>;
const HALAMAN = {
  ruang: dynamic(() => import("./RuangGuru"), { ssr: false, loading: memuat }),
  monitor: dynamic(() => import("./MonitorKelas"), { ssr: false, loading: memuat }),
  latihan: dynamic(() => import("./LatihanGuru"), { ssr: false, loading: memuat }),
};

export function HanyaBrowser({ halaman }: { halaman: keyof typeof HALAMAN }) {
  const Halaman = HALAMAN[halaman];
  return <Halaman />;
}
