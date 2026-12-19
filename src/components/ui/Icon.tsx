// Ikon SVG buatan sendiri (bukan emoji, bukan pustaka ikon). Grid 24×24,
// garis 1,75 px, ujung membulat, satu warna (currentColor) supaya mewarisi
// warna teks. Beberapa ikon (gapura, arka) bermotif khas proyek ini.

import type { SVGProps } from "react";

const PATHS = {
  // Gapura candi bentar: dua menara terbelah dengan celah di tengah.
  gapura: "M3 21V11l2-2V6l2-2 2 2v3l1 1v11M21 21V11l-2-2V6l-2-2-2 2v3l-1 1v11M2 21h20M7 13v3M17 13v3",
  // Matahari Arka: lingkaran dengan delapan kelopak kawung sebagai sinar.
  arka: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M12 2.5c1 1.6 1 3 0 4-1-1-1-2.4 0-4M12 21.5c-1-1.6-1-3 0-4 1 1 1 2.4 0 4M2.5 12c1.6-1 3-1 4 0-1 1-2.4 1-4 0M21.5 12c-1.6 1-3 1-4 0 1-1 2.4-1 4 0M5.3 5.3c1.8.4 2.8 1.4 2.8 2.8-1.4 0-2.4-1-2.8-2.8M18.7 18.7c-1.8-.4-2.8-1.4-2.8-2.8 1.4 0 2.4 1 2.8 2.8M18.7 5.3c-.4 1.8-1.4 2.8-2.8 2.8 0-1.4 1-2.4 2.8-2.8M5.3 18.7c.4-1.8 1.4-2.8 2.8-2.8 0 1.4-1 2.4-2.8 2.8",
  geser: "M9 7 4 12l5 5M15 7l5 5-5 5",
  lompat: "M12 19V6M7 11l5-5 5 5M6 21h12",
  kencang: "M7 13l5-5 5 5M7 19l5-5 5 5",
  kibor: "M3 6.5h18v11H3zM6.5 10h1M10 10h1M13.5 10h1M17 10h.5M8 14h8",
  sentuh: "M9 11V5.5a1.5 1.5 0 0 1 3 0V11M12 10V8.5a1.5 1.5 0 0 1 3 0V11M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5-2.7L4 15a1.5 1.5 0 0 1 2.4-1.8L9 15",
  api: "M12 21c-3.9 0-6.5-2.6-6.5-6 0-3.6 3-5.7 3.6-9.5 2.5 1.6 3.4 3.6 3.4 5.8 1-.7 1.7-1.8 2-3.1 2.2 1.8 4 4.3 4 6.8 0 3.4-2.6 6-6.5 6zM12 21c-1.5 0-2.6-1.1-2.6-2.6 0-1.6 1.3-2.5 2.6-4.1 1.3 1.6 2.6 2.5 2.6 4.1 0 1.5-1.1 2.6-2.6 2.6",
  kilat: "M13 2.5 5 13.5h6l-1 8 8-11h-6z",
  jam: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M12 7.5V12l3 2",
  benar: "M4.5 12.5l5 5L19.5 7",
  salah: "M6 6l12 12M18 6 6 18",
  rumah: "M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  ulang: "M4 12a8 8 0 1 0 2.3-5.6M4 4v4.5h4.5",
  suara: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11",
  bisu: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5",
  piala: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M9.5 17h5v3.5h-5z",
  salin: "M9 9h10.5v11.5H9zM15 9V4H4.5v11.5H9",
  unduh: "M12 4v11M7 10.5l5 5 5-5M4.5 20h15",
  buku: "M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20",
  pena: "M15 4.5l4.5 4.5L9 19.5H4.5V15zM12.5 7l4.5 4.5",
  orang: "M12 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M5 20.5c.6-3.6 3.4-6 7-6s6.4 2.4 7 6",
  tautan: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  sampah: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5",
  // Tameng bundar bermotif garis tengah (perisai prajurit).
  tameng: "M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6zM12 3v18M7 10.5h10",
  // Kepala buto (raksasa) bertanduk dengan dua taring.
  taring: "M6.5 9.5 4 4.5l4.5 2.5M17.5 9.5 20 4.5l-4.5 2.5M12 6.5c4 0 6.5 3 6.5 7S15.5 20 12 20s-6.5-2.5-6.5-6.5 2.5-7 6.5-7zM9.5 12.5h.01M14.5 12.5h.01M10 16.5l.8 1.8.7-1.8M14 16.5l-.8 1.8-.7-1.8",
  hati: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z",
  rintangan: "M3 10h18v5H3zM6 15v5M18 15v5M7 10l3 5M13 10l3 5",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
