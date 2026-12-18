// Bunyi bernuansa gamelan yang DISINTESIS dengan Web Audio API — tanpa file audio.
// Nada memakai pendekatan tangga nada slendro (5 nada, jarak hampir rata ±240 cent).

let ctx: AudioContext | null = null;
let muted = false;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || muted) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume(); // kebijakan autoplay: aktif setelah interaksi
  return ctx;
}

const BASE = 293.66; // D4
const slendro = (step: number) => BASE * Math.pow(2, (step * 240) / 1200);

/** Bilah logam (bonang/saron): nada dasar + parsial inharmonis, peluruhan cepat. */
function bilah(freq: number, when = 0, dur = 0.9, gain = 0.18) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + when;
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  out.connect(a.destination);
  for (const [ratio, amp] of [
    [1, 1],
    [2.76, 0.35],
    [5.4, 0.12],
  ] as const) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq * ratio, t);
    g.gain.value = amp;
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur);
  }
}

/** Gong: frekuensi rendah dengan sedikit "wow" (penurunan nada) dan gaung panjang. */
function gong(when = 0, gain = 0.3) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + when;
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 3);
  out.connect(a.destination);
  for (const [f, amp] of [
    [72, 1],
    [108, 0.4],
    [151, 0.25],
  ] as const) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f * 1.03, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.6);
    g.gain.value = amp;
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 3);
  }
}

/** Ketukan kendang pendek. */
function kendang(gain = 0.12) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(180, t);
  o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + 0.16);
}

export const suara = {
  mulai: () => gong(0, 0.25),
  gapura: () => bilah(slendro(4), 0, 0.6, 0.12),
  benar: () => [0, 1, 2, 4].forEach((s, i) => bilah(slendro(s + 5), i * 0.09)),
  salah: () => {
    bilah(slendro(2), 0, 0.7, 0.16);
    bilah(slendro(1), 0.14, 0.9, 0.16);
  },
  lompat: () => kendang(0.08),
  jatuh: () => bilah(slendro(0), 0, 1.2, 0.14),
  finis: () => {
    gong(0, 0.3);
    [0, 2, 4, 5, 7].forEach((s, i) => bilah(slendro(s + 5), 0.25 + i * 0.12, 1.1));
  },
  setMuted: (m: boolean) => {
    muted = m;
  },
};
