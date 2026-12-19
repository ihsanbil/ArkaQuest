// Ornamen batik sebagai pola SVG buatan sendiri (bukan gambar raster).
// Kawung = kebijaksanaan (modal soal). Parang = semangat pantang menyerah (saat salah).

import { useId } from "react";

type Props = {
  motif: "kawung" | "parang";
  color?: string;
  opacity?: number;
  className?: string;
};

export function BatikPattern({ motif, color = "#3F2716", opacity = 0.06, className = "" }: Props) {
  const id = useId().replace(/:/g, "");
  return (
    <svg aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} style={{ opacity }}>
      <defs>
        {motif === "kawung" ? (
          <pattern id={id} width="48" height="48" patternUnits="userSpaceOnUse">
            {/* Empat elips (buah aren) mengelilingi satu titik pusat */}
            <g fill="none" stroke={color} strokeWidth="2">
              <ellipse cx="24" cy="11" rx="7" ry="10" />
              <ellipse cx="24" cy="37" rx="7" ry="10" />
              <ellipse cx="11" cy="24" rx="10" ry="7" />
              <ellipse cx="37" cy="24" rx="10" ry="7" />
            </g>
            <circle cx="24" cy="24" r="2.2" fill={color} />
            <circle cx="0" cy="0" r="2.2" fill={color} />
            <circle cx="48" cy="48" r="2.2" fill={color} />
          </pattern>
        ) : (
          <pattern id={id} width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            {/* Lekuk "S" berulang menyerupai ombak/lereng parang */}
            <path d="M0 20 C 10 4, 20 4, 20 20 S 30 36, 40 20" fill="none" stroke={color} strokeWidth="3" />
            <path d="M0 0 H40 M0 40 H40" stroke={color} strokeWidth="2" />
            <circle cx="10" cy="30" r="2" fill={color} />
          </pattern>
        )}
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
