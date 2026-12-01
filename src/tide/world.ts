import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { World } from "../engine/Stage";
import { rng, canvasTex } from "../engine/tex";
import { PersonSprite, Look } from "../film/person";

export const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x: number, z: number) => { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi; const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf); return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v); };

// ---- the beast: a bottle. Wide belly (the "stomach") with the town on its floor, narrowing into a long throat going up to a crack of light.
const PROF: [number, number][] = [[0, 74], [8, 82], [22, 78], [36, 66], [48, 52], [60, 36], [72, 23], [86, 15], [110, 11.5], [160, 10.5], [262, 10]];
export const wallR = (y: number) => {
  if (y <= PROF[0][0]) return PROF[0][1];
  for (let i = 0; i < PROF.length - 1; i++) {
    const [y0, r0] = PROF[i], [y1, r1] = PROF[i + 1];
    if (y <= y1) return lerp(r0, r1, smooth((y - y0) / (y1 - y0)));
  }
  return PROF[PROF.length - 1][1];
};
export const THROAT_TOP = 262;
// the climbing wall sits exactly between two ribs (ribs are at 9.7 deg + k*20 deg)
export const WALL_A = (-80.3 * Math.PI) / 180;
export const wallPt = (r: number, y: number, side = 0): [number, number, number] => [Math.cos(WALL_A) * r - Math.sin(WALL_A) * side, y, Math.sin(WALL_A) * r + Math.cos(WALL_A) * side];

export type Mood = { sky: string; fog: string; fogN: number; fogF: number; key: string; keyI: number; amb: string; ambI: number; hemiSky: string; hemiGround: string; shaft: number; glow: string; glowI: number; spores: string };
export const MOODS: Record<string, Mood> = {
  // golden-pink evening of the town
  dusk: { sky: "#7a3a46", fog: "#7a3a46", fogN: 70, fogF: 330, key: "#ffd9a0", keyI: 2.0, amb: "#d88a7a", ambI: 0.95, hemiSky: "#f0a890", hemiGround: "#a04a52", shaft: 0.11, glow: "#ffcf80", glowI: 0.9, spores: "#ffe2a0" },
  // night: the tide glows sick green
  night: { sky: "#1c2a24", fog: "#1d2e26", fogN: 40, fogF: 230, key: "#9cffc0", keyI: 0.7, amb: "#4c8a6a", ambI: 0.7, hemiSky: "#5e9a7a", hemiGround: "#40303a", shaft: 0.05, glow: "#b5ffd0", glowI: 0.9, spores: "#b8ff90" },
  dawn: { sky: "#e9a18a", fog: "#d99a86", fogN: 60, fogF: 330, key: "#fff0c8", keyI: 2.5, amb: "#f0b09a", ambI: 1.0, hemiSky: "#ffd2a8", hemiGround: "#b8626a", shaft: 0.2, glow: "#fff4c8", glowI: 1.6, spores: "#fff0b0" },
  sunset: { sky: "#6c2d3c", fog: "#7a3040", fogN: 45, fogF: 250, key: "#ff9a5a", keyI: 1.6, amb: "#b8587a", ambI: 0.85, hemiSky: "#e07a70", hemiGround: "#702a44", shaft: 0.14, glow: "#ff9a60", glowI: 1.0, spores: "#ffb070" },
  tide: { sky: "#16301a", fog: "#1a3a22", fogN: 30, fogF: 190, key: "#a8ff7a", keyI: 0.8, amb: "#3f8a4a", ambI: 0.8, hemiSky: "#6aba58", hemiGround: "#3a2a34", shaft: 0.04, glow: "#d0ffa0", glowI: 0.6, spores: "#c8ff70" },
  gag: { sky: "#3a0f1c", fog: "#3d1020", fogN: 30, fogF: 200, key: "#ff6a5a", keyI: 1.0, amb: "#a8384a", ambI: 0.8, hemiSky: "#c04a58", hemiGround: "#401424", shaft: 0.06, glow: "#ffb0a0", glowI: 1.3, spores: "#ff9a80" },
};
const mixMood = (a: Mood, b: Mood, k: number): Mood => {
  const c = (x: string, y: string) => "#" + new THREE.Color(x).lerp(new THREE.Color(y), k).getHexString();
  return { sky: c(a.sky, b.sky), fog: c(a.fog, b.fog), fogN: lerp(a.fogN, b.fogN, k), fogF: lerp(a.fogF, b.fogF, k), key: c(a.key, b.key), keyI: lerp(a.keyI, b.keyI, k), amb: c(a.amb, b.amb), ambI: lerp(a.ambI, b.ambI, k), hemiSky: c(a.hemiSky, b.hemiSky), hemiGround: c(a.hemiGround, b.hemiGround), shaft: lerp(a.shaft, b.shaft, k), glow: c(a.glow, b.glow), glowI: lerp(a.glowI, b.glowI, k), spores: c(a.spores, b.spores) };
};

// ---- cast ----
const L = (seed: number, coat: string, o: Partial<Look> = {}): Look => ({ seed, coat, vest: "#efe6d2", trousers: "#3a3350", hair: "side", hairColor: "#4a3022", ...o });
export const CAST: Look[] = [
  L(201, "#f0b429", { hair: "side", hairColor: "#5a3a26", trousers: "#2e3e5e", headR: 195 }),                // 0 Eli (yellow raincoat)
  L(202, "#d8425e", { hair: "curly", hairColor: "#e8742a", trousers: "#3a2f4e", headR: 190, vest: "#ffe9c8" }),  // 1 Leah (red coat, orange curls)
  L(203, "#6e3a86", { hat: "top", mustache: true, tie: "#d9a441", bodyW: 290, trousers: "#2a2234", hair: "none" }), // 2 Mayor
  L(204, "#4f8a6a", { hat: "bonnet", hairColor: "#c8a24a" }),
  L(205, "#c9703a", { hair: "bald", beard: "wedge" }),
  L(206, "#5a74b8", { hair: "curly", hairColor: "#2a2230", glasses: true }),
  L(207, "#b04a8a", { hat: "cap", hairColor: "#3a3a58" }),
  L(208, "#8a8a4a", { hair: "side", hairColor: "#9a6a3a", mustache: true }),
  L(209, "#3a9aa0", { hat: "bonnet", hairColor: "#d8584a" }),
  L(210, "#a8683a", { hair: "curly", hairColor: "#6a3a2a", beard: "wedge" }),
  L(211, "#7a5aa8", { hair: "side", hairColor: "#e0b04a", glasses: true }),
];

export type TWorld = World & {
  setMood: (a: string, b?: string, k?: number) => void;
  people: PersonSprite[];
  setTide: (y: number) => void;
  setWave: (amp: number, speed: number, squeeze: number) => void;
  setShaft: (k: number) => void;
  lamps: THREE.PointLight[];
  key: THREE.DirectionalLight;
  spores: THREE.Points;
  ropeGroup: THREE.Group;
  setRope: (len: number) => void;
  gauge: THREE.Group;
  ribAt: (k: number, t: number) => THREE.Vector3;
};

export const buildWorld = (W: number, H: number): TWorld => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 1500);
  const R = rng(11);

  // lights
  const amb = new THREE.AmbientLight("#d88a7a", 1);
  const hemi = new THREE.HemisphereLight("#f0a890", "#a04a52", 0.6);
  const key = new THREE.DirectionalLight("#ffd9a0", 2);
  key.position.set(-20, 140, 40); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera; sc.left = -50; sc.right = 50; sc.top = 50; sc.bottom = -50; sc.near = 1; sc.far = 320; key.shadow.bias = -0.0008;
  scene.add(amb, hemi, key, key.target);
  const lamps = [0, 1, 2].map(() => { const l = new THREE.PointLight("#ffb46a", 0, 26, 1.4); scene.add(l); return l; });

  scene.fog = new THREE.Fog("#7a3a46", 70, 330);
  scene.background = new THREE.Color("#7a3a46");

  // ----- the walls (lathe), displaced on the CPU so the outline pass sees the same shape -----
  const SEG = 96, PTS = 150;
  const pp: THREE.Vector2[] = [];
  for (let i = 0; i < PTS; i++) { const k = i / (PTS - 1); const y = THROAT_TOP * Math.pow(k, 1.9); pp.push(new THREE.Vector2(wallR(y), y)); }
  const wallG = new THREE.LatheGeometry(pp, SEG);
  const wp = wallG.attributes.position as THREE.BufferAttribute;
  const base = new Float32Array(wp.array);
  const wcol = new Float32Array(wp.count * 3);
  const fleshA = new THREE.Color("#e0907c"), fleshB = new THREE.Color("#b03a4c"), fleshC = new THREE.Color("#7a1f36"), vein = new THREE.Color("#7a2438");
  const rugae = (a: number, y: number) => Math.sin(a * 11 + y * 0.18 + Math.sin(a * 3) * 1.2);
  for (let i = 0; i < wp.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
    const a = Math.atan2(z, x);
    const rg = rugae(a, y) * 0.5 + 0.5;
    const n = vnoise(a * 6 + 4, y * 0.12) * 0.6 + vnoise(a * 17, y * 0.35) * 0.4;
    const k = smooth(y / 110);
    const c = new THREE.Color().copy(fleshA).lerp(fleshB, Math.min(1, k * 1.4)).lerp(fleshC, smooth((y - 70) / 120));
    c.multiplyScalar(0.78 + 0.35 * rg * (1 - 0.5 * k) + 0.18 * n);
    const vv = Math.pow(Math.abs(Math.sin(a * 5 + n * 5 + y * 0.05)), 18); // veins
    c.lerp(vein, vv * 0.7);
    wcol[i * 3] = c.r; wcol[i * 3 + 1] = c.g; wcol[i * 3 + 2] = c.b;
  }
  wallG.setAttribute("color", new THREE.BufferAttribute(wcol, 3));
  const applyWalls = (t: number, amp: number, speed: number, sq: number) => {
    for (let i = 0; i < wp.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2];
      const r0 = Math.hypot(x, z) || 1; const a = Math.atan2(z, x);
      let d = rugae(a, y) * (y < 60 ? 1.6 : 0.5) + (vnoise(a * 8 + 3, y * 0.2) - 0.5) * 3.2;
      if (amp > 0 || sq > 0) {
        const ph = y * 0.09 - t * speed;
        d += -amp * (0.5 + 0.5 * Math.sin(ph)) * (y > 40 ? Math.min(6, (y - 40) * 0.2) : (y * 0.05)) * (0.7 + 0.3 * Math.sin(a * 2 + t * 3));
        d += -sq * (1 + 0.5 * Math.sin(a * 3 + t * 9)) * (y < 120 ? 2.4 : 1.2);
      }
      const r = r0 + d; wp.setXYZ(i, (x / r0) * r, y, (z / r0) * r);
    }
    wp.needsUpdate = true; wallG.computeVertexNormals();
  };
  applyWalls(0, 0, 0, 0);
  const walls = new THREE.Mesh(wallG, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide }));
  walls.receiveShadow = true; scene.add(walls);

  // floor
  const floorG = new THREE.CircleGeometry(80, 72); floorG.rotateX(-Math.PI / 2);
  const fp = floorG.attributes.position as THREE.BufferAttribute; const fcol = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), z = fp.getZ(i); const n = 0.88 + 0.2 * vnoise(x * 0.18 + 9, z * 0.18) + 0.08 * vnoise(x * 0.9, z * 0.9); const d = Math.hypot(x, z); const c = new THREE.Color("#c98a74").lerp(new THREE.Color("#8a3a48"), smooth((d - 34) / 46)); fcol[i * 3] = c.r * n; fcol[i * 3 + 1] = c.g * n; fcol[i * 3 + 2] = c.b * n; }
  floorG.setAttribute("color", new THREE.BufferAttribute(fcol, 3));
  const floor = new THREE.Mesh(floorG, new THREE.MeshLambertMaterial({ vertexColors: true })); floor.receiveShadow = true; scene.add(floor);

  // ----- the tide -----
  const rippleT = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#a6e05c"; g.fillRect(0, 0, w, h); const r = rng(5);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(255,255,200,${0.1 + r() * 0.2})`; g.lineWidth = 2 + r() * 3; g.beginPath(); const x = r() * w, y = r() * h; g.ellipse(x, y, 10 + r() * 30, 3 + r() * 8, 0, 0, 6.3); g.stroke(); }
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,120,30,${0.08 + r() * 0.1})`; g.beginPath(); g.arc(r() * w, r() * h, 4 + r() * 16, 0, 7); g.fill(); }
  }, { repeat: true });
  rippleT.repeat.set(10, 10);
  const waterM = new THREE.MeshLambertMaterial({ map: rippleT, color: "#a8c870", emissive: "#2c5a1a", emissiveIntensity: 0.3, transparent: true, opacity: 0.72 });
  const water = new THREE.Mesh(new THREE.CircleGeometry(95, 72).rotateX(-Math.PI / 2), waterM); water.position.y = -5; water.receiveShadow = true; scene.add(water);

  // ----- ribs (the climbable bone arches) -----
  const ribsG = new THREE.Group(); scene.add(ribsG);
  const ribCurves: THREE.CatmullRomCurve3[] = [];
  const boneM = new THREE.MeshLambertMaterial({ color: "#f3e8cc" });
  const ribGeos: THREE.BufferGeometry[] = [];
  const NR = 18;
  for (let k = 0; k < NR; k++) {
    const th = (k / NR) * Math.PI * 2 + 0.17;
    const rp = (r: number, y: number) => new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
    const curve = new THREE.CatmullRomCurve3([rp(58, -2), rp(64, 14), rp(62, 30), rp(50, 46), rp(34, 58), rp(20, 64)]);
    ribCurves.push(curve);
    const tg = new THREE.TubeGeometry(curve, 44, 1.5, 8, false);
    const pos = tg.attributes.position as THREE.BufferAttribute; const ring = 9;
    for (let i = 0; i < pos.count; i++) { const seg = Math.floor(i / ring); const t = seg / 44; const c = curve.getPointAt(Math.min(1, t)); const f = lerp(1.0, 0.42, t) * (1 + 0.15 * Math.sin(t * 30 + k)); pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * f, c.y + (pos.getY(i) - c.y) * f, c.z + (pos.getZ(i) - c.z) * f); }
    tg.computeVertexNormals(); ribGeos.push(tg);
    // knob at the base
    const kb = new THREE.SphereGeometry(2.6, 10, 8); const c0 = curve.getPoint(0.02); kb.translate(c0.x, c0.y + 0.4, c0.z); ribGeos.push(kb);
  }
  const ribs = new THREE.Mesh(mergeGeometries(ribGeos.map((g) => g.index ? g.toNonIndexed() : g))!, boneM); ribs.castShadow = true; ribs.receiveShadow = true; ribsG.add(ribs);

  // ----- bone houses -----
  const houseGeos: THREE.BufferGeometry[] = [];
  const glowGeos: THREE.BufferGeometry[] = [];
  const colG = (g: THREE.BufferGeometry, c: string) => { const ng = g.index ? g.toNonIndexed() : g; const cc = new THREE.Color(c); const arr = new Float32Array(ng.attributes.position.count * 3); for (let i = 0; i < arr.length; i += 3) { arr[i] = cc.r; arr[i + 1] = cc.g; arr[i + 2] = cc.b; } ng.setAttribute("color", new THREE.BufferAttribute(arr, 3)); return ng; };
  const xf = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => { g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); return g; };
  const bone = (len: number, r: number) => { const g = new THREE.CylinderGeometry(r, r, len, 7); const a = new THREE.SphereGeometry(r * 1.55, 7, 6); a.translate(0, len / 2, 0); const b = new THREE.SphereGeometry(r * 1.55, 7, 6); b.translate(0, -len / 2, 0); return mergeGeometries([g.toNonIndexed(), a.toNonIndexed(), b.toNonIndexed()])!; };
  const house = (x: number, z: number, w: number, d: number, h: number, ry: number, hue: string, roof: string) => {
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const P = (lx: number, ly: number, lz: number) => [x + lx * cs + lz * sn, ly, z - lx * sn + lz * cs] as [number, number, number];
    const wall = new THREE.BoxGeometry(w, h, d); const [wx, wy, wz] = P(0, h / 2, 0); houseGeos.push(colG(xf(wall, wx, wy, wz, ry), hue));
    // gabled roof
    const sh = new THREE.Shape(); sh.moveTo(-w / 2 - 0.5, 0); sh.lineTo(w / 2 + 0.5, 0); sh.lineTo(0, h * 0.55); sh.closePath();
    const rg = new THREE.ExtrudeGeometry(sh, { depth: d + 1.2, bevelEnabled: false }); rg.translate(0, 0, -(d + 1.2) / 2); const [rx2, ry2, rz2] = P(0, h, 0); houseGeos.push(colG(xf(rg, rx2, ry2, rz2, ry), roof));
    // bone beams on the corners + a ridge femur
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const b = bone(h + 0.6, 0.22); const [bx, by, bz] = P(sx * w / 2, h / 2, sz * d / 2); houseGeos.push(colG(xf(b, bx, by, bz, ry), "#fff6e0")); }
    const rid = bone(d + 2.4, 0.26); const [qx, qy, qz] = P(0, h + h * 0.55, 0); houseGeos.push(colG(xf(rid, qx, qy, qz, ry, Math.PI / 2), "#fff6e0"));
    // round vertebra window (glows) and door
    const win = new THREE.CircleGeometry(Math.min(w, h) * 0.2, 12); const [fx, fy, fz] = P(w * 0.22, h * 0.62, d / 2 + 0.06); glowGeos.push(xf(win, fx, fy, fz, ry));
    const door = new THREE.BoxGeometry(w * 0.26, h * 0.52, 0.2); const [dx, dy, dz] = P(-w * 0.2, h * 0.26, d / 2 + 0.05); houseGeos.push(colG(xf(door, dx, dy, dz, ry), "#4a2a2a"));
  };
  const HS: [number, number, number, number, number, number, string, string][] = [
    [-16, 12, 6.5, 5.2, 5.0, 0.45, "#efe2c2", "#c6a074"], [-30, 2, 7, 6, 5.6, 1.2, "#f4e8cc", "#b88a62"], [-34, 24, 6.2, 5.4, 4.8, 0.7, "#e8dab8", "#cba87a"],
    [18, 14, 6.8, 5.6, 5.2, -0.5, "#f1e4c6", "#c19a6c"], [32, 6, 7.2, 5.8, 6.0, -1.2, "#f6ead0", "#b78a60"], [30, 28, 6.4, 5.2, 4.8, -0.8, "#e9dcba", "#c9a478"],
    [-8, -22, 7, 5.6, 5.4, 0.15, "#f3e6c8", "#c29c70"], [12, -26, 6.6, 5.4, 5.0, -0.2, "#efe3c4", "#b98d64"], [-26, -20, 6.2, 5.2, 4.6, 0.9, "#f0e2c0", "#cfae80"],
    [26, -18, 6.4, 5.2, 5.2, -0.9, "#f4e7ca", "#c09a6e"], [-2, 34, 9.5, 7.5, 7.5, Math.PI, "#f7ecd4", "#9a6a8a"], [-42, -6, 6.4, 5.4, 4.8, 1.5, "#e9dcbc", "#c7a276"], [42, -8, 6.6, 5.6, 5.0, -1.5, "#efe2c2", "#bb9068"],
  ];
  HS.forEach((h) => house(...h));
  const houses = new THREE.Mesh(mergeGeometries(houseGeos)!, new THREE.MeshLambertMaterial({ vertexColors: true })); houses.castShadow = true; houses.receiveShadow = true; scene.add(houses);
  const glowWin = new THREE.Mesh(mergeGeometries(glowGeos.map((g) => g.index ? g.toNonIndexed() : g))!, new THREE.MeshBasicMaterial({ color: "#ffcf70", side: THREE.DoubleSide, fog: false })); glowWin.userData.ndHide = true; scene.add(glowWin);
  // mayor's hall tower (a spine/vertebra stack)
  { const tg: THREE.BufferGeometry[] = []; for (let i = 0; i < 6; i++) { const v = new THREE.TorusGeometry(2.0 - i * 0.18, 0.7, 8, 14); v.rotateX(Math.PI / 2); v.translate(-2, 8.2 + i * 1.2, 34); tg.push(colG(v, "#fff3da")); } const sp = new THREE.ConeGeometry(0.7, 3, 7); sp.translate(-2, 16.6, 34); tg.push(colG(sp, "#fff3da")); const tm = new THREE.Mesh(mergeGeometries(tg)!, new THREE.MeshLambertMaterial({ vertexColors: true })); tm.castShadow = true; scene.add(tm); }

  // ----- streets paved with swallowed anchors + boots -----
  const paveG: THREE.BufferGeometry[] = [];
  const anchorGeo = () => { const s = new THREE.BoxGeometry(0.22, 1.5, 0.22); const bar = new THREE.BoxGeometry(0.9, 0.18, 0.18); bar.translate(0, 0.45, 0); const ring = new THREE.TorusGeometry(0.2, 0.06, 6, 10); ring.translate(0, 0.85, 0); const arm = new THREE.TorusGeometry(0.55, 0.1, 6, 10, Math.PI); arm.rotateZ(Math.PI); arm.translate(0, -0.55, 0); return mergeGeometries([s.toNonIndexed(), bar.toNonIndexed(), ring.toNonIndexed(), arm.toNonIndexed()])!; };
  const bootGeo = () => { const sh = new THREE.BoxGeometry(0.42, 0.7, 0.42); sh.translate(0, 0.35, -0.1); const ft = new THREE.BoxGeometry(0.44, 0.3, 0.9); ft.translate(0, 0.15, 0.2); return mergeGeometries([sh.toNonIndexed(), ft.toNonIndexed()])!; };
  for (let i = 0; i < 420; i++) {
    const a = R() * 6.283, r = 2 + Math.pow(R(), 0.9) * 50; const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (HS.some((h) => Math.abs(x - h[0]) < h[2] * 0.7 + 1 && Math.abs(z - h[1]) < h[3] * 0.7 + 1)) continue;
    const isA = R() < 0.4; const g = isA ? anchorGeo() : bootGeo(); const s = (isA ? 0.8 : 1) * (0.8 + R() * 0.7);
    g.scale(s, s, s); g.rotateX(isA ? Math.PI / 2 + (R() - 0.5) * 0.3 : (R() - 0.5) * 0.4); g.rotateY(R() * 6.3); g.translate(x, 0.12, z);
    paveG.push(colG(g, isA ? (R() < 0.5 ? "#6a7478" : "#7a5a44") : (R() < 0.5 ? "#6a4630" : "#4a3a34")));
  }
  const pave = new THREE.Mesh(mergeGeometries(paveG)!, new THREE.MeshLambertMaterial({ vertexColors: true })); pave.castShadow = true; pave.receiveShadow = true; scene.add(pave);
  // cobble discs (flat stones) to read as a road
  { const cg: THREE.BufferGeometry[] = []; for (let i = 0; i < 1500; i++) { const a = R() * 6.283, r = 1.5 + Math.pow(R(), 1.1) * 56; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (HS.some((h) => Math.abs(x - h[0]) < h[2] * 0.6 + 0.4 && Math.abs(z - h[1]) < h[3] * 0.6 + 0.4)) continue; const g = new THREE.CylinderGeometry(0.5 + R() * 0.5, 0.55 + R() * 0.5, 0.1, 7); g.translate(x, 0.05, z); cg.push(colG(g, ["#a9788a", "#c49a86", "#d6b49a", "#9a6a78"][Math.floor(R() * 4)])); } const cm = new THREE.Mesh(mergeGeometries(cg)!, new THREE.MeshLambertMaterial({ vertexColors: true })); cm.receiveShadow = true; scene.add(cm); }

  // giant anchor monument in the plaza
  const monument = new THREE.Group(); {
    const m = new THREE.MeshLambertMaterial({ color: "#6a7a86" });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 8, 8), m); shaft.position.y = 4;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.5, 0.5), m); bar.position.y = 6.2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.22, 8, 16), m); ring.position.y = 8.6;
    const arm = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.38, 8, 20, Math.PI), m); arm.rotation.z = Math.PI; arm.position.y = 3.6;
    monument.add(shaft, bar, ring, arm); monument.position.set(7, 0, -6); monument.rotation.y = 0.5; monument.rotation.z = 0.12;
    monument.traverse((o) => { (o as any).castShadow = true; (o as any).receiveShadow = true; }); scene.add(monument);
  }

  // hero boot (big, for close-ups): leather shaft, toe cap, sole, laces
  { const lea = new THREE.MeshLambertMaterial({ color: "#7a4a30" }), dark = new THREE.MeshLambertMaterial({ color: "#2e2018" }), cap = new THREE.MeshLambertMaterial({ color: "#5a3622" });
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 1.15, 12), lea); sh.position.set(0, 0.75, -0.25);
    const ft = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 1.0), lea); ft.position.set(0, 0.28, 0.25);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), cap); toe.scale.set(1, 0.85, 1.25); toe.position.set(0, 0.3, 0.72);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 1.6), dark); sole.position.set(0, 0.06, 0.38);
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.26, 0.4), dark); heel.position.set(0, 0.17, -0.2);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 6, 14), dark); rim.rotation.x = Math.PI / 2; rim.position.set(0, 1.33, -0.25);
    const hb = new THREE.Group(); hb.add(sh, ft, toe, sole, heel, rim); for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), new THREE.MeshLambertMaterial({ color: "#e8d8b0" })); l.position.set(0, 0.5 + i * 0.16, 0.12 - i * 0.04); l.rotation.z = (i % 2 ? 1 : -1) * 0.2; hb.add(l); }
    hb.position.set(-3.5, 0, -1.5); hb.rotation.set(0.0, 0.6, 0.2); hb.traverse((o) => { (o as any).castShadow = true; (o as any).receiveShadow = true; }); scene.add(hb); }
  // tide gauge: a bone post with painted year marks (the tide climbs higher every year)
  const gauge = new THREE.Group(); {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 14, 8), boneM); post.position.y = 7; gauge.add(post);
    const marks: [number, string][] = [[0.7, "#ffd24a"], [1.3, "#ff9a3a"], [2.0, "#ff5a3a"], [2.8, "#d83a4a"]];
    marks.forEach(([y, c]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 0.5), new THREE.MeshLambertMaterial({ color: c })); b.position.set(0.9, y, 0); gauge.add(b); });
    gauge.position.set(-9, 0, -12); gauge.traverse((o) => { (o as any).castShadow = true; }); scene.add(gauge);
  }

  // ----- the throat: bright crack of light + god ray -----
  const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(15, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#fff6d0", fog: false })); glowDisc.position.y = THROAT_TOP + 4; glowDisc.userData.ndHide = true; scene.add(glowDisc);
  const sprT = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(255,250,220,1)"); gr.addColorStop(0.25, "rgba(255,240,180,0.6)"); gr.addColorStop(1, "rgba(255,220,150,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprT, color: "#fff2c0", transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); halo.scale.set(120, 120, 1); halo.position.y = THROAT_TOP - 6; halo.userData.ndHide = true; scene.add(halo);
  const shaftM = new THREE.MeshBasicMaterial({ color: "#ffe9b0", transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(14, 60, THROAT_TOP, 40, 1, true), shaftM); shaft.position.y = THROAT_TOP / 2; shaft.userData.ndHide = true; scene.add(shaft);

  // ----- rope up the throat wall (length animated) -----
  const ropeGroup = new THREE.Group(); scene.add(ropeGroup);
  const ROPE_ANG = WALL_A;
  const ropePts = (len: number) => { const pts: THREE.Vector3[] = []; const n = 40; for (let i = 0; i <= n; i++) { const y = 0.3 + (len * i) / n; const r = wallR(y) - 3.9; pts.push(new THREE.Vector3(Math.cos(ROPE_ANG) * r, y, Math.sin(ROPE_ANG) * r)); } return pts; };
  const ropeMat = new THREE.MeshLambertMaterial({ color: "#d8b070", emissive: "#4a3010", emissiveIntensity: 0.4 });
  let ropeMesh: THREE.Mesh | null = null; let ropeLen = -1;
  const setRope = (len: number) => {
    if (Math.abs(len - ropeLen) < 0.05) return; ropeLen = len;
    if (ropeMesh) { ropeGroup.remove(ropeMesh); ropeMesh.geometry.dispose(); ropeMesh = null; }
    if (len < 0.5) return;
    ropeMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts(len)), 40, 0.08, 5, false), ropeMat); ropeGroup.add(ropeMesh);
  };

  // ----- people -----
  const people = CAST.map((l, i) => { const p = new PersonSprite(l, i < 2 ? 1.45 : 1.8); p.mesh.visible = false; scene.add(p.mesh); return p; });

  // ----- spores around camera -----
  const SN = 900; const sg = new THREE.BufferGeometry(); const sp = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) { sp[i * 3] = (R() - 0.5) * 60; sp[i * 3 + 1] = R() * 30; sp[i * 3 + 2] = (R() - 0.5) * 60; }
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const sporeT = canvasTex(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); });
  const spores = new THREE.Points(sg, new THREE.PointsMaterial({ color: "#ffe2a0", map: sporeT, size: 0.28, transparent: true, opacity: 0.8, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  spores.frustumCulled = false; spores.userData.ndHide = true; scene.add(spores);
  const sporeBase = new Float32Array(sp);

  // ----- mood -----
  const setMood = (a: string, b?: string, k = 0) => {
    const m = b ? mixMood(MOODS[a], MOODS[b], k) : MOODS[a];
    (scene.fog as THREE.Fog).color.set(m.fog); (scene.fog as THREE.Fog).near = m.fogN; (scene.fog as THREE.Fog).far = m.fogF; (scene.background as THREE.Color).set(m.sky);
    key.color.set(m.key); key.intensity = m.keyI; amb.color.set(m.amb); amb.intensity = m.ambI * 0.7; hemi.color.set(m.hemiSky); hemi.groundColor.set(m.hemiGround); hemi.intensity = 0.55;
    shaftM.opacity = m.shaft; (glowDisc.material as THREE.MeshBasicMaterial).color.set(m.glow); (halo.material as THREE.SpriteMaterial).color.set(m.glow); (halo.material as THREE.SpriteMaterial).opacity = Math.min(1, m.glowI * 0.7);
    (spores.material as THREE.PointsMaterial).color.set(m.spores);
  };
  let wave = { amp: 0, speed: 0, sq: 0 }; let lastWall = "";
  return {
    scene, camera, people, lamps, key, spores, ropeGroup, gauge, setRope, setMood, ribAt: (k: number, t: number) => ribCurves[((k % NR) + NR) % NR].getPointAt(Math.min(1, Math.max(0, t))),
    setTide: (y: number) => { water.position.y = y; },
    setWave: (amp, speed, sq) => { wave = { amp, speed, sq }; },
    setShaft: (k) => { shaftM.opacity = k; },
    update: (t, f, post) => {
      rippleT.offset.set(t * 0.03, t * 0.021);
      water.position.y += Math.sin(t * 1.3) * 0.0 + 0; void post;
      const sig = `${wave.amp.toFixed(2)}|${wave.sq.toFixed(2)}`;
      if (wave.amp > 0 || wave.sq > 0) { applyWalls(t, wave.amp, wave.speed, wave.sq); lastWall = sig; }
      else if (lastWall !== "") { applyWalls(0, 0, 0, 0); lastWall = ""; }
      ribsG.scale.set(1 + wave.sq * 0.02, 1, 1 + wave.sq * 0.02);
      // spores follow the camera, drift up
      const pos = spores.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { let y = (sporeBase[i * 3 + 1] + t * 0.9 + Math.sin(t * 0.6 + i) * 0.8) % 30; pos.setXYZ(i, camera.position.x + sporeBase[i * 3] + Math.sin(t * 0.4 + i * 1.7) * 1.2, camera.position.y - 8 + y, camera.position.z + sporeBase[i * 3 + 2]); }
      pos.needsUpdate = true;
    },
  } as TWorld;
};
