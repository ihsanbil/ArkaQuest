"use client";

// Kilatan tepi layar singkat saat kejadian penting (benar, kena, prasasti menyala).
// Mengikuti bus efek; dimatikan bila pengguna meminta gerak dikurangi.

import { useEffect, useState } from "react";
import { efek, gerakDikurangi, type JenisEfek } from "@/lib/efek";

const WARNA: Partial<Record<JenisEfek, string>> = {
  benar: "rgb(242 201 76 / 0.35)",
  prasasti: "rgb(242 201 76 / 0.45)",
  kena: "rgb(229 83 61 / 0.5)",
  finis: "rgb(242 201 76 / 0.5)",
  monsterKalah: "rgb(155 209 122 / 0.35)",
};

export function Kilatan() {
  const [k, setK] = useState<{ id: number; warna: string } | null>(null);
  useEffect(
    () =>
      efek.dengar((e) => {
        const warna = WARNA[e.jenis];
        if (!warna || gerakDikurangi()) return;
        setK({ id: performance.now(), warna });
      }),
    [],
  );
  if (!k) return null;
  return (
    <div
      key={k.id}
      className="kilatan"
      aria-hidden="true"
      style={{ background: `radial-gradient(ellipse at center, transparent 45%, ${k.warna} 100%)` }}
      onAnimationEnd={() => setK(null)}
    />
  );
}
