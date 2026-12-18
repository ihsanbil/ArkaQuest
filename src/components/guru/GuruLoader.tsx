"use client";

// Ruang Guru membaca localStorage saat inisialisasi, jadi hanya dirender di browser.
import dynamic from "next/dynamic";

const RuangGuru = dynamic(() => import("./RuangGuru"), {
  ssr: false,
  loading: () => <p className="p-8 text-center text-mori-100/70">Memuat Ruang Guru...</p>,
});

export function GuruLoader() {
  return <RuangGuru />;
}
