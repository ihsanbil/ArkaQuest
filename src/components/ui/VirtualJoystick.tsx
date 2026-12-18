"use client";

// Kontrol layar sentuh: joystick "mengambang" di separuh kiri layar, tombol lompat,
// dan tombol E yang muncul saat ada yang bisa diajak berinteraksi.
// Menulis ke store.input SAJA (tidak ada komponen React yang berlangganan input),
// sehingga menggerakkan joystick tidak memicu re-render.

import { useRef, useState } from "react";
import { useGameStore } from "@/store/useGameStore";
import { Icon } from "./Icon";

const RADIUS = 56; // px

function setInput(patch: Partial<{ x: number; y: number; jump: boolean }>) {
  const s = useGameStore.getState();
  useGameStore.setState({ input: { ...s.input, ...patch } });
}

export function VirtualJoystick() {
  const pointer = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const near = useGameStore((s) => s.nearInteract !== null && s.dialog === null && s.quiz === null);
  const interact = useGameStore((s) => s.interact);
  const [knob, setKnob] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== null) return;
    pointer.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    origin.current = { x: e.clientX, y: e.clientY };
    setKnob({ ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointer.current) return;
    let dx = e.clientX - origin.current.x;
    let dy = e.clientY - origin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS;
      dy = (dy / d) * RADIUS;
    }
    setInput({ x: dx / RADIUS, y: -dy / RADIUS }); // layar: y ke bawah positif
    setKnob((k) => k && { ...k, dx, dy });
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    setInput({ x: 0, y: 0 });
    setKnob(null);
  };

  return (
    <>
      <div
        className="absolute bottom-0 left-0 top-1/3 z-10 w-1/2"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-label="Joystick gerak"
      >
        {knob ? (
          <div className="pointer-events-none absolute" style={{ left: knob.ox - RADIUS, top: knob.oy - RADIUS }}>
            <div className="size-28 rounded-full border-2 border-arka-500/70 bg-sogan-950/30" />
            <div
              className="absolute size-12 rounded-full bg-arka-500/90 shadow-lg"
              style={{ left: RADIUS - 24 + knob.dx, top: RADIUS - 24 + knob.dy }}
            />
          </div>
        ) : (
          <div className="pointer-events-none absolute bottom-[calc(2rem+env(safe-area-inset-bottom))] left-8 size-28 rounded-full border-2 border-dashed border-mori-50/40" />
        )}
      </div>

      <div className="absolute bottom-[calc(2rem+env(safe-area-inset-bottom))] right-6 z-10 flex items-end gap-3">
        {near && (
          <button
            type="button"
            aria-label="Interaksi"
            onClick={interact}
            className="grid size-16 place-items-center rounded-full border-2 border-arka-500 bg-sogan-900/85 text-xl font-bold text-arka-500 shadow-xl active:scale-95"
          >
            E
          </button>
        )}
        <button
          type="button"
          aria-label="Lompat"
          className="grid size-20 place-items-center rounded-full border-2 border-arka-500 bg-sogan-900/85 text-arka-500 shadow-xl active:scale-95 active:bg-arka-500 active:text-sogan-950"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setInput({ jump: true });
          }}
          onPointerUp={() => setInput({ jump: false })}
          onPointerCancel={() => setInput({ jump: false })}
        >
          <Icon name="lompat" size={30} />
        </button>
      </div>
    </>
  );
}
