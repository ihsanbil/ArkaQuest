"use client";

// Peta mini Pulau Arka (pojok kanan atas). Bagian tetap (wilayah, prasasti)
// digambar React; penanda pemain digerakkan langsung lewat ref setiap frame
// (requestAnimationFrame) supaya tidak memicu render ulang React.

import { useEffect, useRef } from "react";
import { posisiPemain } from "@/lib/posisi";
import { CANDI, PENJAGA_PULAU, REGIONS, WORLDS } from "@/lib/world/worlds";
import { useGameStore } from "@/store/useGameStore";

export function PetaMini() {
  const worldId = useGameStore((s) => s.world);
  const lit = useGameStore((s) => s.prasastiLit);
  const candiOpen = useGameStore((s) => s.candiOpen);
  const region = useGameStore((s) => s.region);
  const panah = useRef<SVGGElement>(null);
  const world = WORLDS[worldId];

  useEffect(() => {
    let id = 0;
    const loop = () => {
      const p = posisiPemain;
      // yaw 0 = menghadap +Z (ke bawah di peta); panah digambar menghadap ke atas.
      panah.current?.setAttribute("transform", `translate(${p.x} ${p.z}) rotate(${((Math.PI - p.yaw) * 180) / Math.PI})`);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);

  if (!world.bounds) return null;
  const [x0, x1, z0, z1] = world.bounds;
  return (
    <div className="panel-sogan w-32 overflow-hidden p-1.5 sm:w-44" data-testid="peta-mini">
      <svg viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} className="block aspect-square w-full rounded-md" aria-label="Peta mini Pulau Arka">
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
        {(world.prasasti ?? []).map((p) => {
          const menyala = lit.includes(p.id);
          return (
            <circle
              key={p.id}
              cx={p.pos[0]}
              cy={p.pos[2]}
              r={menyala ? 3.5 : 4.5}
              fill={menyala ? "#8FD694" : candiOpen ? "#6B6B6B" : "#FFD36B"}
              stroke="#2C1A11"
              strokeWidth={1.5}
            />
          );
        })}
        <g ref={panah}>
          <circle r={6} fill="#2C1A11" opacity={0.5} />
          <path d="M0 -7 L5 5 L0 2 L-5 5 Z" fill="#FFFFFF" stroke="#2C1A11" strokeWidth={1.2} />
        </g>
      </svg>
      <div className="mt-1 truncate text-center text-[11px] font-semibold text-arka-400">{region ? REGIONS[region].nama : world.nama}</div>
    </div>
  );
}
