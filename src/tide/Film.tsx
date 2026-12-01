import React from "react";
import { AbsoluteFill, useCurrentFrame, interpolate } from "remotion";
import * as THREE from "three";
import { Stage } from "../engine/Stage";
import { PostParams } from "../engine/post";
import { setToonStyle, FILM_TOON } from "../engine/toon2d";
import { setClock, PersonPose } from "../film/person";
import { buildWorld, TWorld, smooth, wallR, wallPt } from "./world";
import { Captions, groupWords, FONT } from "./Captions";
import { WORDS } from "./words";

export const FPS = 30;
export const DUR = 69.2;
const CARDS = groupWords(WORDS as any);

// ---------- camera toolkit ----------
export type CamKey = [number, [number, number, number], [number, number, number], number];
const mono = (ts: number[], ys: number[], t: number) => {
  const n = ts.length; if (t <= ts[0]) return ys[0]; if (t >= ts[n - 1]) return ys[n - 1];
  const d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (ts[i + 1] - ts[i]));
  m.push(d[0]); for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2); m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b; if (h > 9) { const tau = 3 / Math.sqrt(h); m[i] = tau * a * d[i]; m[i + 1] = tau * b * d[i]; } }
  let i = 0; while (i < n - 2 && t > ts[i + 1]) i++;
  const hh = ts[i + 1] - ts[i], u = (t - ts[i]) / hh;
  return (2 * u ** 3 - 3 * u ** 2 + 1) * ys[i] + (u ** 3 - 2 * u ** 2 + u) * hh * m[i] + (-2 * u ** 3 + 3 * u ** 2) * ys[i + 1] + (u ** 3 - u ** 2) * hh * m[i + 1];
};
type Cam = { p: [number, number, number]; q: [number, number, number]; fov: number };
const keysCam = (keys: CamKey[]) => (t: number): Cam => {
  const ts = keys.map((k) => k[0]); const c = (i: 1 | 2, a: number) => mono(ts, keys.map((k) => k[i][a]), t);
  return { p: [c(1, 0), c(1, 1), c(1, 2)], q: [c(2, 0), c(2, 1), c(2, 2)], fov: mono(ts, keys.map((k) => k[3]), t) };
};
// orbit around a centre
const orbit = (cx: number, cy: number, cz: number, r0: number, r1: number, a0: number, a1: number, h0: number, h1: number, dur: number, fov: number | [number, number] = 40, ty = cy) => (lt: number): Cam => {
  const k = Math.min(1, lt / dur); const a = a0 + (a1 - a0) * k; const r = r0 + (r1 - r0) * k; const h = h0 + (h1 - h0) * k;
  const f = Array.isArray(fov) ? fov[0] + (fov[1] - fov[0]) * k : fov;
  return { p: [cx + Math.sin(a) * r, h, cz + Math.cos(a) * r], q: [cx, ty, cz], fov: f };
};
const shk = (t: number, k: number) => Math.sin(t * 31 + k) * 0.5 + Math.sin(t * 57 + k * 2.3) * 0.35 + Math.sin(t * 91 + k * 4.1) * 0.15;

// ---------- people ----------
type Show = { x: number; z: number; y?: number; walk?: number; face?: PersonPose["face"]; pose?: Partial<PersonPose>; scale?: number; sit?: boolean };
const fcalm = { eyes: "half", brows: "flat", mouth: "line" } as const;
const fworry = { eyes: "open", brows: "worried", mouth: "o" } as const;
const fscared = { eyes: "ring", brows: "worried", mouth: "o", sweat: true } as const;
const fhurt = { eyes: "squint", brows: "worried", mouth: "frown", sweat: true } as const;
const fgrin = { eyes: "happy", brows: "up", mouth: "grin" } as const;
const fyell = { eyes: "happy", brows: "up", mouth: "open" } as const;
const fdet = { eyes: "open", brows: "angry", mouth: "line" } as const;
const fsmug = { eyes: "half", brows: "smug", mouth: "smirk" } as const;
const swing = (ph: number, k = 0.5) => ({ armL: { sh: 0.3 + k * Math.sin(ph * Math.PI * 2), el: -0.25 }, armR: { sh: 0.3 - k * Math.sin(ph * Math.PI * 2), el: -0.25 } });
const cheerArms = (t: number, i = 0) => ({ armL: { sh: 2.7 + 0.35 * Math.sin(t * 13 + i), el: 0 }, armR: { sh: 2.7 - 0.35 * Math.sin(t * 13 + i), el: 0 } });
const climbArms = (t: number) => ({ armL: { sh: 2.9 + 0.4 * Math.sin(t * 5), el: 0 }, armR: { sh: 2.9 - 0.4 * Math.sin(t * 5), el: 0 } });
const brace = (t: number, i = 0) => ({ armL: { sh: 0.5, el: -2.3 }, armR: { sh: 0.5, el: -2.3 }, sway: Math.sin(t * 22 + i) * 1.6 });
const blinkAt = (t: number, i: number) => (Math.abs(((t + i * 0.83) % 2.6) - 1.3) < 0.07 ? 1 : 0);
const hammer = (g: CanvasRenderingContext2D, x: number, y: number) => { g.save(); g.translate(x, y); g.rotate(-0.5); g.fillStyle = "#6a4a30"; g.strokeStyle = "#2e1c2c"; g.lineWidth = 6; g.fillRect(-7, -110, 14, 120); g.strokeRect(-7, -110, 14, 120); g.fillStyle = "#8a96a0"; g.fillRect(-38, -128, 76, 36); g.strokeRect(-38, -128, 76, 36); g.restore(); };
const ropeCoil = (g: CanvasRenderingContext2D, x: number, y: number) => { g.save(); g.translate(x, y); g.strokeStyle = "#2e1c2c"; g.lineWidth = 8; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(0, -10 + i * 10, 54, 22, 0, 0, 6.3); g.stroke(); } g.strokeStyle = "#e0b878"; g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(0, -10 + i * 10, 54, 22, 0, 0, 6.3); g.stroke(); } g.restore(); };
const headY = (i: number, s = 1) => (i < 2 ? 1.45 : 1.8) * 0.75 * s;

type Ctx = { lamp: number; lampAt?: [number, number, number] };
type Shot = {
  t0: number; t1: number;
  mood: [string, string?, ((lt: number) => number)?];
  cam: (lt: number) => Cam;
  shake?: (lt: number) => number;
  roll?: (lt: number) => number;
  tide?: (lt: number) => number;
  wave?: (lt: number, t: number) => [number, number, number]; // amp, speed, squeeze
  rope?: (lt: number) => number;
  setup?: (w: TWorld, lt: number, t: number, show: (i: number, s: Show, extra?: (g: CanvasRenderingContext2D, x: number, y: number) => void) => void, ctx: Ctx) => void;
  ink?: string; vig?: number; dof?: number; shaft?: number; flash?: string;
};
const DRY = -0.6;
const LWD = 4.5; // distance in front of the wall (the wall surface is displaced by up to ~3)
const lw = (y: number, side = 0) => wallPt(wallR(y) - LWD, y, side); // a point on the climbing wall, in front of it
const wp = (r: number, side = 0) => { const q = wallPt(r, 0, side); return { x: q[0], z: q[2] }; };
const pulse = (t: number, f: number, k = 1) => Math.pow(0.5 + 0.5 * Math.sin(t * f), 2) * k;

// ---------- the cut (every cut lands on a word of the voiceover) ----------
const SHOTS: Shot[] = [
  // 0 HOOK: dive down the throat into the town, mid-motion on frame one
  { t0: 0, t1: 2.2, mood: ["dusk"], shaft: 0.22, tide: () => DRY,
    cam: keysCam([[0, [0, 190, 24], [0, 0, 0], 66], [1.0, [6, 80, 38], [0, 6, 0], 56], [2.2, [-3, 16, 38], [0, 3, 2], 44]]),
    shake: (lt) => 0.5 - 0.2 * lt, roll: (lt) => 0.12 * (1 - lt / 2.2),
    setup: (w, lt, t, show) => { for (let i = 3; i < 9; i++) show(i, { x: -14 + i * 4.5, z: 6 + (i % 3) * 3, walk: t * 1.5 + i * 0.17, face: fcalm, pose: swing(t * 1.5 + i * 0.17) }); } },
  // 1 "and every night the floor gets wetter" - ankle-level glide, tide creeping in
  { t0: 2.2, t1: 4.6, mood: ["dusk", "night", (lt) => smooth(lt / 2.2)], shaft: 0.08, tide: (lt) => 0.02 + 0.26 * smooth(lt / 2.4),
    cam: keysCam([[0, [-15, 0.5, 24], [-7, 0.45, 12], 38], [2.4, [3, 0.45, 13], [9, 0.55, 3], 34]]),
    shake: () => 0.35, roll: (lt) => 0.03 * Math.sin(lt * 2),
    setup: (w, lt, t, show) => { show(4, { x: 1.0 + lt * 0.6, z: 8, walk: t * 1.6, face: fworry, pose: swing(t * 1.6) }); show(7, { x: 5.5 - lt * 0.4, z: 4.5, walk: t * 1.4 + 0.3, face: fworry, pose: swing(t * 1.4) }); } },
  // 2 "We call it the tide." - crane up from the water, flash on THE TIDE
  { t0: 4.6, t1: 7.0, mood: ["night", "tide", (lt) => smooth(lt / 1.4)], shaft: 0.05, tide: (lt) => 0.3 + 0.1 * smooth(lt / 2),
    cam: keysCam([[0, [0, 0.35, 19], [0, 0.7, 9], 40], [1.0, [10, 3, 26], [0, 0.6, 4], 46], [2.4, [26, 15, 44], [0, 0, 0], 58]]),
    shake: (lt) => 0.25 + (lt < 0.6 ? 0.6 : 0), roll: (lt) => 0.05 * Math.sin(lt * 3.3),
    setup: (w, lt, t, show) => { show(5, { x: -3, z: 6, walk: 0, face: fworry, pose: { sway: Math.sin(t * 4) * 0.6 } }); } },
  // 3 "By midnight it reaches your knees" - wading neighbour, low push-in
  { t0: 7.0, t1: 9.3, mood: ["tide"], shaft: 0.04, tide: (lt) => 0.4 + 0.4 * smooth(lt / 2.3), ink: "#10221a",
    cam: keysCam([[0, [2.0, 0.55, 10.5], [0, 0.9, 6], 36], [1.2, [1.2, 0.5, 9], [0, 0.85, 6], 32], [2.3, [0.5, 0.45, 8.2], [0, 0.75, 6], 27]]),
    shake: () => 0.3, roll: (lt) => 0.04 * Math.sin(lt * 2.4),
    setup: (w, lt, t, show, c) => { c.lamp = 0.8; c.lampAt = [0, 2.4, 7.5]; show(6, { x: 0, z: 6, scale: 1.15, face: lt < 1.2 ? fworry : fscared, pose: { sway: Math.sin(t * 3) * 0.4, armL: { sh: 0.5, el: -0.4 }, armR: { sh: 0.5, el: -0.4 } } }); } },
  // 4 "and it burns," - face close-up, wince, sizzle
  { t0: 9.3, t1: 10.9, mood: ["tide", "gag", (lt) => smooth(lt / 1.2) * 0.6], tide: () => 0.8, ink: "#10221a", dof: 0.8,
    cam: keysCam([[0, [0.6, 1.62, 8.2], [0, 1.6, 6], 30], [1.6, [0.25, 1.62, 7.4], [0, 1.6, 6], 22]]),
    shake: (lt) => 1.0 + (lt < 0.2 ? 1.2 : 0), roll: (lt) => 0.09 * Math.sin(lt * 28),
    setup: (w, lt, t, show, c) => { c.lamp = 1.0; c.lampAt = [0.5, 2.4, 7.4]; show(6, { x: 0, z: 6, scale: 1.15, face: fhurt, pose: { sway: Math.sin(t * 34) * 1.4, armL: { sh: 0.9, el: -0.5 }, armR: { sh: 0.9, el: -0.5 } } }); } },
  // 5 "so we climb the ribs and wait for morning." - the whole town climbs the bone arches
  { t0: 10.9, t1: 13.3, mood: ["tide", "dusk", (lt) => smooth((lt - 1.2) / 1.2)], tide: (lt) => 0.9 + 0.4 * smooth(lt / 2.4), ink: "#10221a",
    cam: keysCam([[0, [42, 2.5, -1], [60, 9, -7], 54], [1.4, [46, 4, -1], [60, 17, -7], 52], [2.4, [49, 6, -1], [58, 26, -7], 50]]),
    shake: () => 0.3, roll: (lt) => 0.06 * Math.sin(lt * 2.1),
    setup: (w, lt, t, show) => { for (let j = 0; j < 7; j++) { const prog = 0.12 + 0.55 * smooth((lt - 0.05 * j) / 2.4); const pr = prog + 0.05 * (j % 3) * (j > 3 ? -1 : 1); const p = w.ribAt([17, 0, 16, 1, 17, 0, 1][j], pr); const rr = Math.hypot(p.x, p.z) || 1; const off = 1.5 * (1 - 0.58 * pr) + 0.5; show(3 + j, { x: p.x - (p.x / rr) * off, z: p.z - (p.z / rr) * off, y: p.y - 0.4, scale: 2.0, face: fworry, pose: { ...climbArms(t + j), walk: t * 1.2 + j } }); } } },
  // 6 "Houses are built from bones." - dawn, dolly past the bone houses
  { t0: 13.3, t1: 14.4, mood: ["dawn"], shaft: 0.2, tide: () => DRY,
    cam: keysCam([[0, [-2, 1.3, 27], [-16, 3.2, 12], 48], [1.1, [-9, 2.0, 21], [-16, 4.2, 12], 40]]),
    shake: () => 0.3, roll: (lt) => 0.05 * (1 - lt),
    setup: (w, lt, t, show) => { show(8, { x: -9, z: 17, walk: t * 1.5, face: fcalm, pose: swing(t * 1.5) }); } },
  { t0: 14.4, t1: 15.5, mood: ["dawn"], shaft: 0.2, tide: () => DRY,
    cam: keysCam([[0, [-5, 1.4, 23], [-15, 3.5, 12.5], 44], [1.1, [-9.5, 4.4, 24], [-15.5, 4.8, 12.5], 40]]),
    shake: () => 0.35, roll: (lt) => -0.06 * Math.sin(lt * 3) },
  // 7 "Streets are paved with swallowed" - top-down glide over cobbles
  { t0: 15.5, t1: 16.85, mood: ["dawn"], shaft: 0.2, tide: () => DRY,
    cam: keysCam([[0, [-9, 1.5, 6.0], [-9, 0, 2.6], 58], [1.4, [3, 1.3, 6.0], [3, 0, 2.6], 52]]),
    shake: () => 0.25, roll: (lt) => 0.1 * Math.sin(lt * 1.4) },
  // "anchors" - the giant anchor
  { t0: 16.85, t1: 17.7, mood: ["dawn"], shaft: 0.2, tide: () => DRY,
    cam: keysCam([[0, [1.0, 1.0, 2.2], [7, 4.0, -6], 56], [0.85, [3.6, 0.7, -1.4], [7, 3.6, -6], 44]]),
    shake: () => 0.4, roll: (lt) => -0.1 + 0.1 * lt },
  // "and boots." - the boot
  { t0: 17.7, t1: 18.7, mood: ["dawn"], shaft: 0.2, tide: () => DRY,
    cam: keysCam([[0, [0.6, 0.5, 2.0], [-3.5, 0.7, -1.5], 46], [1.0, [-0.9, 0.9, 1.6], [-3.5, 0.75, -1.5], 38]]),
    shake: () => 0.3, roll: (lt) => 0.12 - 0.1 * lt },
  // 8 "I'm Eli, I'm twelve," - meet Eli, push in
  { t0: 18.7, t1: 20.4, mood: ["dusk"], shaft: 0.12, tide: () => DRY,
    cam: keysCam([[0, [-1.4, 1.2, 6.4], [-3, 1.05, 4], 36], [1.7, [-2.4, 1.15, 5.3], [-3, 1.05, 4], 28]]),
    shake: () => 0.35, roll: (lt) => 0.04 * Math.sin(lt * 4),
    setup: (w, lt, t, show) => { show(0, { x: -3, z: 4, face: lt < 1.0 ? fgrin : fcalm, pose: { ...(lt > 0.9 ? { armL: { sh: 2.7, el: 0 } } : {}), sway: Math.sin(t * 3) * 0.5 } }); } },
  // 9 "and my sister Leah is obsessed" - orbit reveal of Leah staring up
  { t0: 20.4, t1: 22.6, mood: ["dusk"], shaft: 0.14, tide: () => DRY,
    cam: orbit(-0.7, 1.1, 3.8, 7.5, 5.4, -0.9, 0.55, 1.5, 1.2, 2.2, [40, 32]),
    shake: () => 0.3,
    setup: (w, lt, t, show) => { show(0, { x: -3, z: 4, face: { ...fcalm, look: [0.6, 0] }, pose: { sway: Math.sin(t * 3) * 0.5 } }); show(1, { x: 1.6, z: 3.6, face: { eyes: "open", brows: "up", mouth: "o", look: [0, -1] }, pose: { headTilt: -0.35, armL: { sh: 0.3, el: -0.2 }, armR: { sh: 0.3, el: -0.2 } } }); } },
  // "throat." - whip-tilt up the throat
  { t0: 22.6, t1: 23.4, mood: ["dawn"], shaft: 0.22, tide: () => DRY,
    cam: keysCam([[0, [1.6, 1.2, 5.2], [1.6, 4.5, 1], 52], [0.8, [1.6, 1.2, 5.2], [0, 150, 2], 66]]),
    shake: () => 0.6, roll: () => 0.06,
    setup: (w, lt, t, show) => { show(1, { x: 1.6, z: 3.6, face: { eyes: "open", brows: "up", mouth: "o", look: [0, -1] }, pose: { headTilt: -0.35 } }); } },
  // 10 "There's a crack of light up there." - crane tilt up to the light
  { t0: 23.4, t1: 25.2, mood: ["dawn"], shaft: 0.3, tide: () => DRY,
    cam: keysCam([[0, [0, 1.5, 12], [0, 50, 0], 70], [1.8, [0, 1.6, 6], [0, 262, 0], 46]]),
    shake: () => 0.25, roll: (lt) => 0.1 * (1 - smooth(lt / 1.8)) },
  // 11 "That's the way out, she says." - Leah, determined, points up
  { t0: 25.2, t1: 27.3, mood: ["dawn"], shaft: 0.26, tide: () => DRY,
    cam: keysCam([[0, [0.4, 1.1, 5.9], [1.6, 1.1, 3.6], 33], [1.3, [0.9, 1.15, 5.1], [1.6, 1.15, 3.6], 26], [2.1, [1.2, 1.2, 5.0], [1.6, 1.2, 3.6], 25]]),
    shake: () => 0.35, roll: (lt) => 0.04 * Math.sin(lt * 3),
    setup: (w, lt, t, show) => { show(1, { x: 1.6, z: 3.6, face: lt < 1.3 ? fdet : fgrin, pose: { armR: { sh: 2.9, el: 0 }, sway: Math.sin(t * 3) * 0.4 } }); } },
  // 12 "Nobody has ever climbed it." - vertigo along the wall (dolly-zoom)
  { t0: 27.3, t1: 29.4, mood: ["dusk"], shaft: 0.1, tide: () => DRY,
    cam: keysCam([[0, wallPt(46, 2), wallPt(64, 40), 74], [1.0, wallPt(44, 3), wallPt(56, 80), 84], [2.1, wallPt(42, 4), wallPt(30, 140), 96]]),
    shake: () => 0.5, roll: (lt) => 0.08 * Math.sin(lt * 1.3) },
  // 13 "The walls are slick," - Leah tries the wall and slips
  { t0: 29.4, t1: 31.2, mood: ["night"], shaft: 0.04, tide: (lt) => 0.1 + 0.2 * lt / 1.8, dof: 0.8,
    cam: keysCam([[0, wallPt(64.5, 1.4, 2.2), lw(1.5), 38], [1.8, wallPt(65.5, 1.6, 0.8), lw(1.7), 32]]),
    shake: () => 0.5, roll: (lt) => 0.05 * Math.sin(lt * 4),
    setup: (w, lt, t, show, c) => { c.lamp = 0.9; c.lampAt = wallPt(66, 3, 1.5); const up = Math.max(0, 1.1 * Math.sin(Math.min(1, lt / 1.0) * Math.PI)) * (lt < 1.0 ? 1 : 0); const slip = lt > 1.0 ? Math.min(0.35, (lt - 1.0) * 0.6) : 0; show(1, { ...wp(wallR(0) - LWD, 0), y: up - slip + (lt > 1.2 ? -Math.sin((lt - 1.2) * 12) * 0.06 : 0), face: lt < 1.0 ? fdet : fhurt, pose: { ...climbArms(t * 1.5), walk: t * 2 } }); } },
  // 14 "and every year the tide rises higher." - gauge, tilt up as the water climbs
  { t0: 31.2, t1: 33.5, mood: ["night", "tide", (lt) => smooth(lt / 2)], shaft: 0.04, tide: (lt) => 0.1 + 2.3 * smooth(lt / 2.1),
    cam: keysCam([[0, [-5.5, 0.9, -7.5], [-9, 1.0, -12], 46], [2.3, [-5.5, 2.8, -7.5], [-9, 4.4, -12], 44]]),
    shake: () => 0.35, roll: (lt) => 0.05 * Math.sin(lt * 2) },
  // 15 "So at dawn, Leah took a rope" - dawn, rope in her hands
  { t0: 33.5, t1: 35.3, mood: ["dawn"], shaft: 0.3, tide: () => DRY,
    cam: keysCam([[0, wallPt(52, 1.0, -3.2), wallPt(60, 1.1, 0), 34], [1.8, wallPt(56, 1.15, -1.2), wallPt(60, 1.15, 0), 26]]),
    shake: () => 0.3, roll: (lt) => 0.05 * Math.sin(lt * 2),
    setup: (w, lt, t, show) => { show(1, { ...wp(60), face: fdet, pose: { armL: { sh: 0.6, el: -1.2 }, armR: { sh: 0.6, el: -1.2 } } }, ropeCoil); } },
  // 16 "and started climbing. Then her voice echoed down." - tall tracking shot, she climbs the rope
  { t0: 35.3, t1: 38.9, mood: ["dawn"], shaft: 0.3, tide: () => DRY, rope: (lt) => 4 + 42 * smooth(lt / 3.0),
    cam: (lt) => { const y = 2.4 + 42 * smooth(lt / 3.0); const rl = wallR(y) - LWD; return { p: wallPt(rl - 10 + 2 * smooth(lt / 3.6), Math.max(2, y * 0.8), 3.6 - 1.2 * smooth(lt / 3.6)), q: lw(y + 1.5), fov: 40 + 6 * smooth(lt / 3.6) }; },
    shake: () => 0.3, roll: (lt) => 0.05 * Math.sin(lt * 1.5),
    setup: (w, lt, t, show) => { const y = 2.4 + 42 * smooth(lt / 3.0); show(1, { ...wp(wallR(y) - LWD), y, scale: 1.1, face: fdet, pose: { ...climbArms(t), walk: t * 1.4 } }); } },
  // 17 "The light is real!" - crash zoom to Leah high on the wall, flare
  { t0: 38.9, t1: 40.5, mood: ["dawn"], shaft: 0.4, tide: () => DRY, rope: () => 46, flash: "#fff6d0",
    cam: keysCam([[0, wallPt(30, 18, 5), lw(44.4), 62], [0.5, wallPt(41, 36, 4), lw(44.4), 40], [1.6, wallPt(47, 42, 2.6), lw(44.8), 26]]),
    shake: (lt) => 0.5 + (lt < 0.4 ? 1.0 : 0), roll: (lt) => 0.08 * Math.sin(lt * 9),
    setup: (w, lt, t, show) => { const y = 44.4; show(1, { ...wp(wallR(y) - LWD), y, scale: 1.2, face: fyell, pose: { armL: { sh: 2.9, el: 0 }, armR: { sh: 2.9 + 0.3 * Math.sin(t * 14), el: 0 } } }); } },
  // 18 "Everyone cheered." - crowd in the plaza, whip
  { t0: 40.5, t1: 41.3, mood: ["dawn"], shaft: 0.3, tide: () => DRY,
    cam: orbit(0, 1.4, 2, 9, 6.5, -1.2, 0.2, 1.1, 1.7, 0.8, [44, 38], 1.5),
    shake: () => 0.6,
    setup: (w, lt, t, show) => { for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.3; show(2 + i, { x: Math.cos(a) * 2.6, z: Math.sin(a) * 2.6 + 2, y: Math.abs(Math.sin(t * 8 + i)) * 0.45, face: i % 2 ? fyell : fgrin, pose: cheerArms(t, i) }); } } },
  { t0: 41.3, t1: 42.0, mood: ["dawn"], shaft: 0.3, tide: () => DRY,
    cam: keysCam([[0, [-2.2, 1.05, 5.6], [-3, 1.1, 4], 30], [0.7, [-2.6, 1.1, 5.0], [-3, 1.1, 4], 24]]),
    shake: () => 0.7, roll: (lt) => 0.08 * Math.sin(lt * 14),
    setup: (w, lt, t, show) => { show(0, { x: -3, z: 4, y: Math.abs(Math.sin(t * 9)) * 0.3, face: fyell, pose: cheerArms(t) }); show(2, { x: -5.5, z: 3, y: Math.abs(Math.sin(t * 8 + 1)) * 0.3, face: fgrin, pose: cheerArms(t, 2) }); show(5, { x: -0.8, z: 3.4, y: Math.abs(Math.sin(t * 8 + 2)) * 0.3, face: fgrin, pose: cheerArms(t, 3) }); } },
  // 19 "At sunset" - warm sweep over the town
  { t0: 42.0, t1: 43.0, mood: ["dawn", "sunset", (lt) => smooth(lt / 0.9)], shaft: 0.15, tide: () => DRY,
    cam: keysCam([[0, [-34, 7, 40], [0, 20, -30], 56], [1.0, [-20, 12, 36], [0, 26, -40], 50]]),
    shake: () => 0.2, roll: (lt) => 0.05 },
  // "she slid back, shaking." - fast slide down the rope, hard landing
  { t0: 43.0, t1: 45.0, mood: ["sunset"], shaft: 0.1, tide: () => DRY, rope: () => 46, dof: 0.9,
    cam: (lt) => { const y = 44 - 41 * smooth(lt / 1.15); const land = lt > 1.15; return { p: wallPt(wallR(y) - 12, Math.max(1.8, y)), q: wallPt(wallR(y) - LWD, y - 1), fov: 40 + (land ? 0 : 8) }; },
    shake: (lt) => (lt < 1.15 ? 0.9 : 1.5 * Math.exp(-(lt - 1.15) * 1.5) + 0.4), roll: (lt) => 0.1 * Math.sin(lt * 12),
    setup: (w, lt, t, show, c) => { const y = Math.max(0, 44 - 41 * smooth(lt / 1.15)); const land = lt > 1.15; c.lamp = 0.6; c.lampAt = wallPt(64, 3); show(1, { ...wp(wallR(y) - LWD), y, scale: 1.1, face: land ? fscared : fyell, pose: land ? brace(t * 1.2) : climbArms(t * 3) }); } },
  // 20 "It's not a stomach, she whispered." - dark, whisper, close on shaking Leah
  { t0: 45.0, t1: 47.0, mood: ["night"], shaft: 0.03, tide: (lt) => 0.2 + 0.1 * lt, ink: "#10161a", dof: 0.8,
    cam: keysCam([[0, [0.6, 1.1, 5.9], [1.6, 1.1, 3.6], 28], [2.0, [1.0, 1.1, 5.2], [1.6, 1.1, 3.6], 22]]),
    shake: () => 0.9, roll: (lt) => 0.05 * Math.sin(lt * 5),
    setup: (w, lt, t, show, c) => { c.lamp = 1.0; c.lampAt = [0.8, 2.2, 5.2]; show(1, { x: 1.6, z: 3.6, face: { ...fhurt, look: [0.4, 0.2] }, pose: brace(t, 1) }); show(0, { x: -1.0, z: 3.9, face: fworry, pose: { sway: Math.sin(t * 3) * 0.5 } }); } },
  // 21 "It's a throat." - hard cut, the throat swallows (peristalsis), dolly zoom
  { t0: 47.0, t1: 48.8, mood: ["gag"], shaft: 0.05, tide: () => 0.4, flash: "#ff3a3a", ink: "#1e0a12",
    cam: keysCam([[0, [0, 1.6, 12], [0, 60, 0], 34], [0.9, [0, 1.6, 9], [0, 62, 0], 60], [1.8, [0, 1.6, 6], [0, 64, 0], 92]]),
    shake: () => 0.9, roll: (lt) => 0.1 * Math.sin(lt * 6),
    wave: (lt, t) => [3.0, 4.5, 0.4 + 0.3 * Math.sin(t * 8)] },
  // 22 "The tide isn't acid," - skim over the green tide
  { t0: 48.8, t1: 50.5, mood: ["tide"], shaft: 0.04, tide: () => 1.0, ink: "#10221a",
    cam: keysCam([[0, [-6, 0.7, 12], [2, 0.6, 0], 44], [1.7, [4, 1.2, 8], [10, 0.7, -2], 40]]),
    shake: () => 0.5, roll: (lt) => 0.1 * Math.sin(lt * 2.3),
    wave: (lt, t) => [1.0, 4, 0.15 + 0.15 * Math.sin(t * 6)] },
  // 23 "it's the beast gagging." - convulsing walls
  { t0: 50.5, t1: 52.4, mood: ["gag"], shaft: 0.06, tide: (lt) => 0.7 + 0.2 * Math.sin(lt * 6), ink: "#1e0a12", flash: "#ff3a3a",
    cam: keysCam([[0, [0, 1.8, 11], [0, 14, -30], 58], [1.9, [0, 1.9, 8], [0, 28, -40], 74]]),
    shake: (lt) => 1.3, roll: (lt) => 0.07 * Math.sin(lt * 8),
    wave: (lt, t) => [2.5, 5, 0.8 + 0.8 * pulse(t, 9)] },
  // 24 "For a hundred years" - fast orbit, ribs rattling
  { t0: 52.4, t1: 54.4, mood: ["gag"], shaft: 0.05, tide: () => 0.5, ink: "#1e0a12",
    cam: orbit(0, 2, 0, 10, 7, 0.4, 2.7, 2.2, 3.5, 2.0, [48, 40], 2.2),
    shake: () => 1.1, roll: (lt) => 0.08 * Math.sin(lt * 5),
    wave: (lt, t) => [2.0, 5, 0.6 + 0.6 * pulse(t, 8)],
    setup: (w, lt, t, show) => { for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.3 + 0.4; show(3 + i, { x: Math.cos(a) * 5, z: Math.sin(a) * 5, face: fscared, pose: brace(t, i) }); } } },
  // "...to cough us out." - the COUGH: squeeze spike
  { t0: 54.4, t1: 55.9, mood: ["gag"], shaft: 0.06, tide: (lt) => 0.5 + 0.35 * Math.exp(-lt * 3) * Math.sin(lt * 14), ink: "#1e0a12", flash: "#ffffff",
    cam: keysCam([[0, [0, 2.2, 9], [0, 3.5, 0], 30], [0.35, [0, 2.0, 5.6], [0, 3.0, 0], 24], [1.5, [0, 3.0, 9], [0, 3.5, 0], 38]]),
    shake: (lt) => 2.0 * Math.exp(-lt * 1.4) + 0.5, roll: (lt) => 0.2 * Math.exp(-lt * 2) * Math.sin(lt * 18),
    wave: (lt, t) => [3.5, 7, 2.6 * Math.exp(-lt * 1.6) + 0.3],
    setup: (w, lt, t, show) => { show(0, { x: -1.0, z: 1.0, face: fscared, pose: brace(t, 0) }); show(1, { x: 1.0, z: 1.2, face: fscared, pose: brace(t, 1) }); } },
  // 25 "And we keep hooking ourselves in deeper." - anchors hammered in, dolly along the row
  { t0: 55.9, t1: 57.1, mood: ["sunset"], shaft: 0.08, tide: () => 0.5,
    cam: keysCam([[0, [-10, 1.3, 10], [-4, 1.2, 0], 38], [1.2, [8, 1.4, 10], [4, 1.2, 0], 36]]),
    shake: () => 0.5, roll: () => 0.04,
    wave: (lt, t) => [0, 0, 0.3 + 0.3 * pulse(t, 7)],
    setup: (w, lt, t, show) => { for (let i = 0; i < 6; i++) { const sw = Math.sin(t * 12 + i * 1.3); show(3 + i, { x: -6 + i * 2.4, z: 0 + (i % 2) * 0.8, face: i % 2 ? fdet : fhurt, pose: { armL: { sh: 2.2 + 0.7 * sw, el: -0.6 }, armR: { sh: 2.2 + 0.7 * sw, el: -0.6 }, lean: 0.08 * sw } }, hammer); } } },
  { t0: 57.1, t1: 58.45, mood: ["sunset"], shaft: 0.08, tide: () => 0.7,
    cam: keysCam([[0, [-0.4, 0.5, 3.6], [0.4, 1.4, 0], 52], [1.3, [0.6, 0.9, 2.6], [0.6, 1.5, 0], 36]]),
    shake: () => 0.8, roll: (lt) => 0.12 * Math.sin(lt * 12),
    wave: (lt, t) => [0, 0, 0.3 + 0.3 * pulse(t, 7)],
    setup: (w, lt, t, show) => { const sw = Math.sin(t * 13); show(5, { x: 0.4, z: 0, scale: 1.1, face: fdet, pose: { armL: { sh: 2.4 + 0.7 * sw, el: -0.5 }, armR: { sh: 2.4 + 0.7 * sw, el: -0.5 }, lean: 0.1 * sw } }, hammer); } },
  // 26 "The mayor smiled." - slow creeping push on the mayor
  { t0: 58.45, t1: 59.7, mood: ["sunset"], shaft: 0.1, tide: () => 0.6, ink: "#1e0a12", vig: 0.5,
    cam: keysCam([[0, [0.7, 1.4, 4.2], [0, 1.35, 0], 32], [1.25, [0.2, 1.38, 2.5], [0, 1.35, 0], 20]]),
    shake: () => 0.2, roll: (lt) => 0.03 * Math.sin(lt * 1.5),
    wave: (lt, t) => [0, 0, 0.15 + 0.15 * pulse(t, 7)],
    setup: (w, lt, t, show, c) => { c.lamp = 0.9; c.lampAt = [0.6, 2.4, 2.4]; show(2, { x: 0, z: 0, face: lt < 0.5 ? fsmug : { eyes: "happy", brows: "smug", mouth: "grin" }, pose: { sway: 0, bob: 0 } }); } },
  // 27 "Then we hold tighter." - everyone grips, wide pull-back
  { t0: 59.7, t1: 61.7, mood: ["sunset", "gag", (lt) => smooth(lt / 2) * 0.7], shaft: 0.08, tide: () => 0.8, flash: "#ffffff",
    cam: keysCam([[0, [0, 1.5, 5.5], [0, 1.4, 0], 36], [1.0, [0, 3, 13], [0, 2, 0], 46], [2.0, [0, 14, 40], [0, 3, 0], 56]]),
    shake: (lt) => 0.7, roll: (lt) => 0.05 * Math.sin(lt * 7),
    wave: (lt, t) => [0, 0, 0.5 + 0.5 * pulse(t, 8)],
    setup: (w, lt, t, show) => { for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.3; show(2 + i, { x: Math.cos(a) * 3.2, z: Math.sin(a) * 3.2, face: fdet, pose: brace(t, i) }); } } },
  // 28 "Tonight the walls are shaking" - handheld on Eli, walls convulsing behind
  { t0: 61.7, t1: 63.45, mood: ["gag"], shaft: 0.06, tide: (lt) => 0.55 + 0.1 * Math.sin(lt * 5), ink: "#1e0a12", dof: 0.8,
    cam: keysCam([[0, [1.5, 1.2, 5.2], [0, 1.1, 2.5], 34], [1.7, [1.4, 1.35, 4.9], [0, 1.3, 2.5], 29]]),
    shake: () => 1.6, roll: (lt) => 0.09 * Math.sin(lt * 9),
    wave: (lt, t) => [2.0, 5, 0.8 + 0.8 * pulse(t, 9)],
    setup: (w, lt, t, show, c) => { c.lamp = 0.9; c.lampAt = [1.2, 2.4, 4.8]; show(0, { x: 0, z: 2.5, face: fscared, pose: brace(t, 0) }); } },
  // "harder." - slam-in on the quaking wall
  { t0: 63.45, t1: 64.5, mood: ["gag"], shaft: 0.06, tide: () => 0.8, ink: "#1e0a12", flash: "#ff3a3a",
    cam: keysCam([[0, [0, 2.2, 8], [0, 10, -36], 70], [1.0, [0, 2.8, 5], [0, 18, -44], 52]]),
    shake: () => 2.2, roll: (lt) => 0.16 * Math.sin(lt * 13),
    wave: (lt, t) => [3.0, 6, 1.6 + 1.4 * pulse(t, 11)] },
  // 29 "Something enormous is choking," - a huge bulge squeezes down the throat
  { t0: 64.5, t1: 66.7, mood: ["gag"], shaft: 0.05, tide: () => 0.9, ink: "#1e0a12",
    cam: keysCam([[0, [0, 1.6, 6], [0, 50, 0], 60], [2.2, [0, 1.6, 6], [0, 95, 0], 92]]),
    shake: (lt) => 1.1 + lt * 0.4, roll: (lt) => 0.05 * Math.sin(lt * 4),
    wave: (lt, t) => [5.5, -4, 1.0 + 0.8 * pulse(t, 8)] },
  // 30 "and my town is still holding on." - Eli and Leah hold the rope; pull back to black
  { t0: 66.7, t1: 69.2, mood: ["gag"], shaft: 0.06, tide: (lt) => 0.7 + 0.25 * smooth(lt / 2.5), ink: "#1e0a12", vig: 0.5,
    cam: keysCam([[0, [0, 1.4, 5.2], [-0.2, 1.2, 2.8], 36], [1.4, [0, 3.0, 14], [0, 2.8, 0], 40], [2.5, [0, 18, 50], [0, 7, 0], 56]]),
    shake: () => 1.0, roll: (lt) => 0.04 * Math.sin(lt * 5),
    wave: (lt, t) => [2.2, 5, 0.7 + 0.7 * pulse(t, 8)],
    setup: (w, lt, t, show, c) => { c.lamp = 0.9; c.lampAt = [0, 2.6, 4.2]; show(0, { x: -0.9, z: 2.8, face: fscared, pose: { ...brace(t, 0), armR: { sh: 1.0, el: -0.2 } } }); show(1, { x: 0.9, z: 2.8, face: fdet, pose: { ...brace(t, 1), armL: { sh: 1.0, el: -0.2 } } }); for (let i = 3; i < 9; i++) show(i, { x: -7 + (i - 3) * 2.8, z: 0.5 + (i % 2) * 1.2, face: fdet, pose: brace(t, i) }); } },
];

const shotAt = (t: number) => SHOTS.find((s) => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];

export const FilmWorld: React.FC = () => {
  setToonStyle({ ...FILM_TOON, ink: "#2e1c2c" });
  return <Stage build={(W, H) => {
    const w = buildWorld(W, H);
    const drawn: Record<number, number> = {};
    return { ...w, update: (t: number, f: number, post: PostParams) => {
      const s = shotAt(t); const lt = t - s.t0; setClock(t);
      s.mood[1] ? w.setMood(s.mood[0], s.mood[1], s.mood[2]!(lt)) : w.setMood(s.mood[0]);
      if (s.shaft !== undefined) w.setShaft(s.shaft);
      w.setTide(s.tide ? s.tide(lt) : DRY);
      const wv = s.wave ? s.wave(lt, t) : [0, 0, 0] as [number, number, number]; w.setWave(wv[0], wv[1], wv[2]);
      w.setRope(s.rope ? s.rope(lt) : 0);
      // camera first (people billboard towards it)
      const cam0 = s.cam(lt);
      const c = cam0; const amp = s.shake ? s.shake(lt) : 0.2; const k = amp * 0.07;
      const p = new THREE.Vector3(c.p[0] + shk(t, 1) * k, c.p[1] + shk(t, 5) * k * 0.7, c.p[2] + shk(t, 9) * k);
      const q = new THREE.Vector3(c.q[0] + shk(t, 3) * k * 0.7, c.q[1] + shk(t, 7) * k * 0.5, c.q[2] + shk(t, 11) * k * 0.7);
      if (p.y < 0.2) p.y = 0.2;
      w.camera.position.copy(p); w.camera.fov = c.fov; w.camera.updateProjectionMatrix();
      const roll = s.roll ? s.roll(lt) : 0; w.camera.up.set(Math.sin(roll), Math.cos(roll), 0); w.camera.lookAt(q);
      w.update(t, f, post);
      const qf = Math.floor(f / 2); const qt = (qf * 2) / FPS;
      w.people.forEach((h) => { h.mesh.visible = false; });
      const ctx: Ctx = { lamp: 0 };
      const dark = ["night", "tide", "gag"].includes(s.mood[0]);
      const warm = ["dusk", "dawn", "sunset"].includes(s.mood[0]);
      const show = (i: number, o: Show, extra?: (g: CanvasRenderingContext2D, x: number, y: number) => void) => {
        const h = w.people[i]; const y = o.y ?? 0; h.mesh.visible = true; h.mesh.position.set(o.x, y, o.z); h.mesh.scale.setScalar(o.scale ?? 1);
        const pose: PersonPose = { face: { ...(o.face || fcalm) }, walk: o.walk !== undefined ? ((o.walk % 1) + 1) % 1 : undefined, sit: o.sit, ...(o.pose || {}) };
        h.face(w.camera);
        if (drawn[i] !== qf) {
          setClock(qt); pose.face.blink = pose.face.blink ?? blinkAt(qt, i);
          h.draw(pose, extra ? (g) => extra(g, 480, 760) : undefined); drawn[i] = qf;
        }
        if (s.mood[0] === "gag") h.setLight("#ffb0a8", "#b0707c");
        else if (dark) h.setLight("#c8f0c0", "#7aa890");
        else if (warm) h.setLight("#fff0d8", "#d8c4d8");
      };
      s.setup?.(w, lt, t, show, ctx);
      // lamps (warm lights near the focus so faces read in the dark)
      w.lamps.forEach((l, i) => { l.intensity = i === 0 ? ctx.lamp * 10 : 0; if (i === 0 && ctx.lampAt) l.position.set(...ctx.lampAt); });
      // the key light follows the camera so shadows stay crisp
      w.key.target.position.set(p.x * 0.5, 0, p.z * 0.5); w.key.position.set(p.x * 0.5 - 20, 140, p.z * 0.5 + 40);
      // grade
      const d = p.distanceTo(q);
      post.edgeThin = 0; post.gamma = 0.92; post.saturation = 1.18; post.contrast = 1.02; post.tint.setRGB(1.06, 1.03, 1.04); post.inkColor.set(s.ink || "#2e1c2c"); post.softClip = 0.9; post.edgeWidth = 2.1; post.grain = 0.004; post.animGrain = 0; post.shadowTint.setRGB(0.01, -0.004, 0.012); post.inkAfter = 1;
      post.edgeStrength = 0.9; post.edgeFadeFar = 120; post.ao = 0.3; post.aoRadius = Math.max(0.12, Math.min(d, 40) * 0.08);
      post.focus = Math.min(d, 60); post.focusRange = Math.max(2, Math.min(d, 60) * 0.9) * (s.dof ?? 1.2); post.maxBlur = 2.5; post.nearBlur = 1.5;
      post.bloom = 0.7; post.bloomThreshold = 0.93; post.vignette = s.vig ?? 0.3; post.lift.setRGB(0.02, 0.01, 0.02);
    } };
  }} />;
};

// ---------- HUD overlays + transitions ----------
const pop = (t: number, t0: number, dur = 2.0) => { const a = t - t0; if (a < 0 || a > dur) return null; const sc = a < 0.2 ? 0.3 + 0.9 * Math.sin((a / 0.2) * Math.PI * 0.5) : a < 0.32 ? 1.2 - 0.2 * ((a - 0.2) / 0.12) : 1 + 0.02 * Math.sin(a * 6); const o = a > dur - 0.25 ? (dur - a) / 0.25 : 1; return { s: sc, o }; };
const Tag: React.FC<{ t: number; t0: number; dur?: number; text: string; color?: string; top: number; size?: number; rot?: number }> = ({ t, t0, dur, text, color = "#fff", top, size = 150, rot = -3 }) => {
  const p = pop(t, t0, dur); if (!p) return null;
  return <div style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center", fontFamily: FONT, fontWeight: 400, fontSize: size, color, WebkitTextStroke: `${size * 0.1}px #1a0c16`, paintOrder: "stroke fill", textShadow: "0 10px 0 #1a0c16", transform: `rotate(${rot}deg) scale(${p.s})`, opacity: p.o, lineHeight: 1 }}>{text}</div>;
};
const CUTS = SHOTS.slice(1).map((s) => s.t0);
const FLASHCUT = new Set(SHOTS.filter((s) => s.flash).map((s) => s.t0));

export const Film: React.FC = () => {
  const frame = useCurrentFrame(); const t = frame / FPS;
  const nearest = CUTS.reduce((b, c) => (Math.abs(c - t) < Math.abs(b - t) ? c : b), 1e9);
  const dtc = (t - nearest) * FPS;
  const shot = shotAt(Math.max(0, t));
  const hard = FLASHCUT.has(nearest);
  const flash = hard ? interpolate(dtc, [-1, 0, 6], [0, 0.8, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : interpolate(dtc, [-1.5, 0, 3], [0, 0.22, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const flashColor = hard ? (SHOTS.find((x) => x.t0 === nearest)?.flash || "#fff") : (["night", "tide"].includes(shot.mood[0]) ? "#bfffb0" : "#fff3dc");
  // punch-in on every cut: the picture snaps in and settles (+ tiny twist on hard cuts)
  const punch = dtc >= 0 ? Math.exp(-dtc / 3.2) * (hard ? 0.09 : 0.05) : 0;
  const twist = dtc >= 0 && hard ? Math.exp(-dtc / 3) * 0.02 * (Math.floor(nearest * 10) % 2 ? 1 : -1) : 0;
  // whip pans: the picture slides out before the cut and slides in after it (with blur)
  const WHIP: Record<number, number> = { 4.6: 1, 9.3: -1, 22.6: 1, 40.5: -1, 41.3: 1, 52.4: -1, 54.4: 1, 61.7: -1, 63.45: 1, 64.5: -1, 20.4: 1, 31.2: -1, 55.9: 1, 14.4: -1 };
  const wd = WHIP[Math.round(nearest * 100) / 100] || 0;
  const wx = wd === 0 ? 0 : dtc < 0 ? (dtc > -4 ? -wd * 160 * smooth((dtc + 4) / 4) : 0) : wd * 160 * Math.exp(-dtc / 2.0);
  const wb = Math.abs(wx) / 160 * 16; const wsc = 1 + 0.3 * Math.abs(wx) / 160;
  const fadeOut = interpolate(t, [DUR - 0.9, DUR - 0.03], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const fadeIn = interpolate(frame, [0, 2], [1, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `translateX(${wx}px) scale(${(1 + punch) * wsc}) rotate(${twist}rad)`, filter: wb > 0.3 ? `blur(${wb}px)` : undefined }}><FilmWorld /></AbsoluteFill>
      <Tag t={t} t0={5.0} dur={1.9} text="THE TIDE" color="#b6ff6a" top={250} size={150} rot={-4} />
      <Tag t={t} t0={7.1} dur={1.8} text="MIDNIGHT" color="#ffffff" top={230} size={120} rot={2} />
      <Tag t={t} t0={19.78} dur={1.5} text="12" color="#ffd24a" top={200} size={260} rot={-5} />
      <Tag t={t} t0={27.3} dur={1.8} text="NOBODY" color="#ffffff" top={240} size={130} rot={3} />
      <Tag t={t} t0={39.5} dur={1.3} text="REAL!" color="#ffe45a" top={250} size={170} rot={-4} />
      <Tag t={t} t0={47.8} dur={1.7} text="THROAT" color="#ff5a5a" top={230} size={170} rot={3} />
      <Tag t={t} t0={49.1} dur={1.5} text="NOT ACID" color="#b6ff6a" top={240} size={125} rot={-3} />
      <Tag t={t} t0={52.7} dur={1.6} text="100" color="#ff8a4a" top={190} size={300} rot={-5} />
      <Tag t={t} t0={54.5} dur={1.3} text="COUGH!" color="#ffffff" top={240} size={160} rot={4} />
      <Tag t={t} t0={64.8} dur={1.8} text="?!" color="#ff5a5a" top={200} size={320} rot={5} />
      <Captions cards={CARDS} />
      <AbsoluteFill style={{ background: flashColor, opacity: flash, pointerEvents: "none" }} />
      <AbsoluteFill style={{ background: "#000", opacity: Math.max(fadeOut, fadeIn), pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};
