// Gambar dasar Pulau Arka (tampak atas) untuk peta mini siswa dan peta kelas
// di monitor guru. Satuan SVG = meter dunia: x ke kanan, z ke bawah (utara di atas).
// Tanpa three.js, jadi aman dipakai di halaman guru.

import { CANDI, PENJAGA_PULAU, PULAU, REGIONS } from "@/lib/world/worlds";

const [x0, x1, z0, z1] = PULAU.bounds!;
export const VIEWBOX_PULAU = `${x0} ${z0} ${x1 - x0} ${z1 - z0}`;

export function PetaPulauDasar({ candiOpen = false }: { candiOpen?: boolean }) {
  return (
    <>
      <rect x={x0} y={z0} width={x1 - x0} height={z1 - z0} fill="#3E9CC4" />
      <rect x={-90} y={-95} width={180} height={185} rx={10} fill="#7CC461" stroke="#EBD9A6" strokeWidth={4} />
      <rect x={-90} y={-46} width={72} height={88} fill={REGIONS.hutan.warna} opacity={0.55} />
      <rect x={22} y={-46} width={68} height={88} fill={REGIONS.kota.warna} opacity={0.35} />
      <rect x={-90} y={42} width={180} height={48} fill="#EBD9A6" />
      <rect x={-CANDI.halfWidth} y={-94} width={CANDI.halfWidth * 2} height={42} fill={REGIONS.candi.warna} opacity={0.7} />
      <rect x={-15} y={-15} width={30} height={30} fill="#C9B99B" />
      <line x1={-60} y1={4} x2={30} y2={4} stroke="#D7A96B" strokeWidth={3} />
      <line x1={0} y1={-46} x2={0} y2={46} stroke="#D7A96B" strokeWidth={3} />
      {/* Gerbang candi & Penjaga */}
      <rect x={-4} y={CANDI.gateZ - 1.5} width={8} height={3} fill={candiOpen ? "#8FD694" : "#9B2226"} />
      <circle cx={PENJAGA_PULAU[0]} cy={PENJAGA_PULAU[2]} r={4} fill="#2C1A11" stroke="#E2B93B" strokeWidth={1.5} />
    </>
  );
}
