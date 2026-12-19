"use client";

// Peta mini Pulau Arka (pojok kanan atas). Bagian tetap (wilayah, prasasti)
// digambar React; penanda pemain digerakkan langsung lewat ref setiap frame
// (requestAnimationFrame) supaya tidak memicu render ulang React.

import { useEffect, useRef } from "react";
import { posisiPemain } from "@/lib/posisi";
import { REGIONS, WORLDS } from "@/lib/world/worlds";
import { PetaPulauDasar } from "./PetaPulau";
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
        <PetaPulauDasar candiOpen={candiOpen} />
        {(world.prasasti ?? []).map((p) => {
          const menyala = lit.includes(p.id);
          return (
            <circle
              key={p.id}
              cx={p.pos[0]}
              cy={p.pos[2]}
              r={menyala ? 3.5 : 4.5}
              fill={menyala ? "#8FD694" : candiOpen ? "#6B6B6B" : "#FFD36B"}
              stroke="#3F2716"
              strokeWidth={1.5}
            />
          );
        })}
        <g ref={panah}>
          <circle r={6} fill="#3F2716" opacity={0.5} />
          <path d="M0 -7 L5 5 L0 2 L-5 5 Z" fill="#FFFFFF" stroke="#3F2716" strokeWidth={1.2} />
        </g>
      </svg>
      <div className="mt-1 truncate text-center text-[11px] font-semibold text-arka-400">{region ? REGIONS[region].nama : world.nama}</div>
    </div>
  );
}
