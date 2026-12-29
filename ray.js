// SDF raymarch renderer: one ray per character cell, so every cell inside the
// silhouette gets a glyph (this is how the reference reel is built).
import { W, SCENE_H, GRID_FINE, background4, bloom, BG4, GLOW4, QW } from './engine.js';
import { camera, ease, seg } from './timeline.js';
import { lanternList, seed } from './scene.js';

// Layout solved from the reel's pixel measurements (see MEASURE.md).
export const L = {
  TY1: 348, LY0: 348, LY1: 569,
  RY0: 569, RY1: 661,
  R0: 72, R1: 42,
  KR: 75, RR: 84,
  BASE_HX: 208, BASE_HZ: 152, BASE_HY: 74,
};
const { TY1, LY0, LY1, RY0, RY1, R0, R1, KR, RR, BASE_HX, BASE_HZ, BASE_HY } = L;

const NC = 94;
// Ink pixel list: every pixel a splat touches, so the composite only has to visit
// the pixels that carry glyph ink instead of the whole frame.
let INKP = new Int32Array(1 << 20), INKN = 0;
function inkPush(i) {
  if (INKN === INKP.length) { const b = new Int32Array(INKP.length * 2); b.set(INKP); INKP = b; }
  INKP[INKN++] = i;
}
export const inkCount = () => INKN;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, k) => a + (b - a) * k;

function hash(a, b, c) {
  let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) & 0x7fffffff;
}

// ---- primitives (y is up) ----
function sdCone(px, py, pz, h, r1, r2) {
  // truncated cone, axis y, spans [-h, h], radius r1 at the bottom, r2 at the top
  const qx = Math.hypot(px, pz), qy = py;
  const k1x = r2, k1y = h, k2x = r2 - r1, k2y = 2 * h;
  const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - h;
  const t = clamp(((k1x - qx) * k2x + (k1y - qy) * k2y) / (k2x * k2x + k2y * k2y), 0, 1);
  const cbx = qx - k1x + k2x * t, cby = qy - k1y + k2y * t;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
}

function sdBox(px, py, pz, bx, by, bz, r) {
  const qx = Math.abs(px) - bx + r, qy = Math.abs(py) - by + r, qz = Math.abs(pz) - bz + r;
  const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0);
  return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

function sdEllipsoid(px, py, pz, rx, ry, rz) {
  const k0 = Math.hypot(px / rx, py / ry, pz / rz);
  if (k0 === 0) return -Math.min(rx, ry, rz);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return (k0 * (k0 - 1)) / k1;
}

function sdCapsule(px, py, pz, ax, ay, az, bx, by, bz, r) {
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

// ---- the scene ----
// Tower layout comes from scene.js constants; the base is a rounded slab.
const SHAFT_MID = (TY1 + 0) / 2, SHAFT_H = TY1 / 2;
const KEEP_MID = (LY0 + LY1) / 2, KEEP_H = (LY1 - LY0) / 2;
const ROOF_MID = (RY0 + RY1) / 2, ROOF_H = (RY1 - RY0) / 2;

let HAIR = null;
function hairChain() {
  if (HAIR) return HAIR;
  const chains = [];
  const yTop = LY0 + 26, yBot = 34;
  const OFF = [[-22, -6, 0.92], [0, 12, 1.05], [22, -4, 0.88]];
  for (let c = 0; c < OFF.length; c++) {
    const [ox, oz, rs] = OFF[c];
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const U = i / 16;
      const y = yTop - (yTop - yBot) * Math.pow(U, 0.95);
      const x = ox + 10 * Math.sin(U * 3.4 + c * 1.7) + 16 * U * U * (c - 1);
      const z = 96 + oz + 24 * Math.sin(U * 2.1 + c) * U + 30 * U * U;
      const r = (5 + 11 * Math.pow(U, 1.3)) * rs;
      pts.push([x, y, z, r]);
    }
    chains.push(pts);
  }
  HAIR = chains;
  return HAIR;
}

let LANT = null;
function lanterns() {
  if (LANT) return LANT;
  seed(7);
  LANT = lanternList();
  return LANT;
}

// ---- pop-up book + sundial (the reel's first half) ----
function rotXY(px, py, a) { const c = Math.cos(a), s = Math.sin(a); return [px * c + py * s, -px * s + py * c]; }

function bookSDF(px, py, pz, t) {
  const openT = ease(seg(t, 4.05, 5.35));
  const vis = ease(seg(t, 3.30, 4.05));
  if (vis <= 0.01) return [1e9, 5];
  const top = -34, bot = -92;
  let best = 1e9, bm = 5;
  // page block between the two covers
  const pages = sdBox(px, py - (top - 8 + bot + 8) / 2, pz, 103, Math.abs(bot + 8 - (top - 8)) / 2, 74, 3);
  if (pages < best) { best = pages; bm = 5; }
  // top cover
  const covT = sdBox(px, py - (top - 4), pz, 110, 4, 78, 2);
  if (covT < best) { best = covT; bm = 6; }
  // bottom cover
  const covB = sdBox(px, py - (bot + 4), pz, 110, 4, 78, 2);
  if (covB < best) { best = covB; bm = 6; }
  // spine seam down the middle of the fore edge
  const seam = sdBox(px, py - ((top + bot) / 2), pz - 74, 5, (top - bot) / 2 - 6, 4, 2);
  if (seam < best) { best = seam; bm = 6; }
  return [best + (1 - vis) * 900, bm];
}

function sundialSDF(px, py, pz, t) {
  const on = ease(seg(t, 0.15, 1.15)) * (1 - ease(seg(t, 3.0, 3.8)));
  if (on <= 0.02) return [1e9, 7];
  const sc = 0.55 + 0.45 * ease(seg(t, 0.15, 1.3));
  const R = 235 * sc, tube = 16 * sc;
  const qx = Math.hypot(px, py) - R;
  let d = Math.hypot(qx, pz) - tube;
  const hub = sdEllipsoid(px, py, pz, 40 * sc, 40 * sc, 26 * sc);
  const inner = Math.hypot(Math.hypot(px, py) - 168 * sc, pz) - 5 * sc;
  if (inner < d) d = inner;
  if (hub < d) d = hub;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + t * 0.12;
    const [u, v] = rotXY(px, py, a);
    const spk = sdBox(u - 132 * sc, v, pz, 96 * sc, 4 * sc, 6 * sc, 2);
    if (spk < d) d = spk;
  }
  return [d + (1 - on) * 900, 7];
}

// returns [distance, material] ; 0 stone, 1 roof, 2 moss, 3 hair, 4 lantern, 5 paper, 6 cover, 7 gold
function scene(px, py, pz, t) {
  let d = 1e9, mat = 0;
  const k = Math.max(0.02, ease(seg(t, 5.15, 6.15)));
  const baseY = mix(-70, 0, k);
  if (k > 0.05) {
    const r1 = towerSDF(px, (py - baseY) / k, pz, t);
    if (r1[0] * k < d) { d = r1[0] * k; mat = r1[1]; }
  }
  const b = bookSDF(px, py, pz, t);
  if (b[0] < d) { d = b[0]; mat = b[1]; }
  const sd = sundialSDF(px, py, pz, t);
  if (sd[0] < d) { d = sd[0]; mat = sd[1]; }
  return [d, mat];
}

// ---- one continuous radius profile r(y): mound -> goblet stem -> crown ----
const PY0 = -34, PY1 = LY1;          // book top .. top of the crown
const PH = PY1 - PY0;
const RMAX = 98;                      // widest radius (mound), crown width = 158
const PROF = [
  [0.000, 0.78], [0.050, 0.94], [0.110, 1.00], [0.180, 0.97],
  [0.260, 0.82], [0.330, 0.50], [0.370, 0.38], [0.500, 0.37],
  [0.650, 0.38], [0.720, 0.44], [0.745, 0.84], [0.765, 0.99],
  [0.800, 0.87], [1.000, 0.88],
];
function profFrac(u) {
  if (u <= PROF[0][0]) return PROF[0][1];
  if (u >= PROF[PROF.length - 1][0]) return PROF[PROF.length - 1][1];
  for (let i = 0; i < PROF.length - 1; i++) {
    const a = PROF[i], b = PROF[i + 1];
    if (u <= b[0]) {
      const k = (u - a[0]) / (b[0] - a[0]);
      const e = k * k * (3 - 2 * k);
      return a[1] + (b[1] - a[1]) * e;
    }
  }
  return PROF[PROF.length - 1][1];
}

function towerSDF(px, py, pz, t) {
  const u = (py - PY0) / PH;
  let rp = profFrac(u) * RMAX;
  let mat = 0;
  // arched openings cut into the crown's front face (recessed, gold inside)
  if (u > 0.780 && u < 0.985) {
    const ang = Math.atan2(pz, px);
    const yb = PY0 + PH * 0.800, yt = PY0 + PH * 0.950;
    for (const [ac, w, hw] of [[0, 0.30, 0.085], [-0.60, 0.15, 0.075], [0.60, 0.15, 0.075]]) {
      let da = ang - ac;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const ax = da * 75, ay = py - (yb + yt) / 2;
      const hh = (yt - yb) / 2, ww = w * 75;
      const inBody = Math.abs(ax) < ww && Math.abs(ay) < hh;
      const inTop = Math.abs(ax) < ww && ay >= hh - ww && Math.hypot(ax, ay - hh + ww) < ww;
      if (inBody || inTop) {
        rp -= 16;
        mat = 8;
      } else if (Math.abs(ax) < ww + 7 && Math.abs(ay) < hh + 7) {
        mat = 9;
      }
    }
  }
  if (u < 0.265) mat = 2;
  const rad = (Math.hypot(px, pz) - rp) * 0.72;
  let d = Math.max(rad, PY0 - py, py - PY1);

  if (py > RY0 - 46) {
  // pagoda roof: concave profile built from stacked truncated cones
  const yA = RY0 + (RY1 - RY0) * 0.74, rA = RR * 0.16;
  const prof = (u) => RR * Math.pow(1 - Math.pow(u, 2.1), 0.42);
  const SEG = 5;
  for (let i = 0; i < SEG; i++) {
    const u0 = i / SEG, u1 = (i + 1) / SEG;
    const y0 = RY0 + (yA - RY0) * u0, y1 = RY0 + (yA - RY0) * u1;
    const c = sdCone(px, py - (y0 + y1) / 2, pz, (y1 - y0) / 2, prof(u0), Math.max(rA, prof(u1)));
    if (c < d) { d = c; mat = 1; }
  }
  const brim = Math.max(Math.hypot(px, pz) - (RR + 13), Math.abs(py - (RY0 + 6)) - 7);
  if (brim < d) { d = brim; mat = 1; }
  const cap = sdEllipsoid(px, py - yA, pz, rA, (RY1 - yA) * 0.85, rA);
  if (cap < d) { d = cap; mat = 1; }
  const spire = sdCone(px, py - (RY1 + 26), pz, 38, 7, 1);
  if (spire < d) { d = spire; mat = 1; }
  // eave: radius and height break up per angular sector so the brim is ragged
  const ang = Math.atan2(pz, px);
  const NS = 18;
  const ai = Math.floor(((ang + Math.PI) / (2 * Math.PI)) * NS);
  const hA = hash(ai, 3, 7) % 100, hB = hash(ai, 5, 9) % 100;
  const jr = (hA / 100 - 0.42) * 40;
  const jy = (hB / 100) * 14;
  const er = Math.hypot(px, pz) - (RR + 5 + jr);
  const ey2 = Math.abs(py - (RY0 + 3 - jy)) - 9;
  const eaveD = Math.max(er, ey2);
  if (eaveD < d) { d = eaveD; mat = 1; }
  if (hA > 74) {
    const ca = ang + Math.PI / NS;
    const hang = sdBox(px - (RR + 16 + jr) * Math.cos(ca), py - (RY0 - 20 - jy), pz - (RR + 16 + jr) * Math.sin(ca), 5, 16, 5, 3);
    if (hang < d) { d = hang; mat = 1; }
  }
  }

  if (py > 18 && py < 392 && Math.abs(Math.hypot(px, pz)) < 210) {
  const HC = hairChain();
  for (let k = 0; k < HC.length; k++) {
    const H = HC[k];
    for (let i = 0; i < H.length - 1; i++) {
      const a = H[i], b = H[i + 1];
      const c = sdCapsule(px, py, pz, a[0], a[1], a[2], b[0], b[1], b[2], (a[3] + b[3]) * 0.5);
      if (c < d) { d = c; mat = 3; }
    }
  }
  }
  return [d, mat];
}

function normalAt(px, py, pz, t) {
  const e = 0.9;
  const d0 = scene(px + e, py, pz, t)[0], d1 = scene(px - e, py, pz, t)[0];
  const d2 = scene(px, py + e, pz, t)[0], d3 = scene(px, py - e, pz, t)[0];
  const d4 = scene(px, py, pz + e, t)[0], d5 = scene(px, py, pz - e, t)[0];
  let nx = d0 - d1, ny = d2 - d3, nz = d4 - d5;
  const n = Math.hypot(nx, ny, nz) || 1;
  return [nx / n, ny / n, nz / n];
}

const STONE = [0.52, 0.44, 0.34], ROOFC = [0.42, 0.36, 0.46], MOSS = [0.30, 0.42, 0.20];
const HAIRC = [0.95, 0.62, 0.22], LAMPC = [1.0, 0.62, 0.20];
const LIGHT = (() => { const v = [-0.42, 0.72, 0.55]; const n = Math.hypot(...v); return v.map((x) => x / n); })();


// ---- lanterns, ported from the reel's own lantern(int k) (recovered source, line 720) ----
const smoothstep = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const rnd1 = (s) => { const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

const EXP_LUT = (() => { const n = 1024, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.exp(-(i / n) * 8); return a; })();
function fastExpNeg(x) { return x >= 8 ? 0 : EXP_LUT[(x * 128) | 0]; }

function splatGlyph(img, grid, gx, gy, r, g, b, gain, frame) {
  if (gx < 0 || gy < 0 || gx >= grid.cols || gy >= grid.rows) return;
  const gi = hash(gx, gy, frame) % NC;
  const off = grid.offs[gi], wt = grid.wts[gi];
  const base = (gy * grid.ch) * W + gx * grid.cw;
  for (let k = 0; k < off.length; k++) {
    const i = base + off[k];
    const p = i * 3, w = wt[k] * gain;
    img[p] += w * r; img[p + 1] += w * g; img[p + 2] += w * b;
    inkPush(i);
  }
}

function drawLanterns(img, cam, t, frame, grid) {
  const cw = grid.cw, ch = grid.ch;
  const GILT = [1.0, 0.84, 0.42], COPPER = [0.85, 0.42, 0.18];
  for (let k = 0; k < 21; k++) {
    const seed = 1184 + k * 759, bank = k % 3, row = (k / 3) | 0;
    const tiny = row > 7;
    let far = tiny ? 0.38 * rnd1(seed) : 0.41 + 0.575 * rnd1(seed);
    if (k === 14 || k === 9 || k === 4) far = 0.98;
    const phase = Math.PI * 2 * rnd1(seed + 4);
    const gap = 0.952 * row + 0.184 * bank + 0.31 * rnd1(seed + 84);
    const start = tiny ? 6.18 + 6.38 * rnd1(seed + 19) : 5.96 + gap + (bank === 1 ? 0.23 : 0);
    const age = Math.max(0, t - start);
    if (age <= 0.001) continue;
    const heat = smoothstep(0.06, 0.62, age);
    const pace = 108 + 13 * rnd1(seed + 41);
    const flicker = 0.91 + 0.11 * Math.sin(t * 4.31 + phase) + 0.064 * Math.sin(t * 3.1 + phase * 2);
    const lift = age * pace * (0.76 + 0.24 * smoothstep(0, 1.4, age));
    let x = bank === 0 ? -386 : bank === 1 ? 187 : 341;
    x += 72 * (rnd1(seed + 498) - 0.5);
    const z = -348 + 520 * far;
    const depth = Math.sin(0.64 * age + phase);
    const sway = 21 * depth + 8 * Math.sin(0.83 * age + 0.35 * phase);
    const hub = [x * 0.86 + sway, 49 + lift + 12 * Math.sin(0.91 * age + phase), z];
    const size = (5.31 + 21 * far * far) * (0.57 + 0.54 * rnd1(seed + 3));
    const radius = size * 0.52;
    const tilt = 0.12 * Math.sin(t * 1.62 + phase);
    const rows = 5 + ((size * 0.46) | 0), cols = 6 + ((size * 0.94) | 0);
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const swell = 0.77 + 0.24 * Math.sin(v * 2.43);
      const yy = radius * (v - 0.5) * 2.59;
      for (let i = 0; i < cols; i++) {
        const f = 3.72 * (i / (cols - 1) - 0.5);
        const pleat = 0.86 + 0.14 * Math.sin(13 * f);
        const flame = 1.04 - 0.63 * v + 0.35 * Math.cos(f) * Math.cos(f);
        const nx = Math.sin(f) * swell * radius, nz = Math.cos(f) * swell * radius;
        const ry = yy * ct - nz * st, rz = yy * st + nz * ct;
        const wx = hub[0] + nx, wy = hub[1] + ry, wz = hub[2] + rz;
        const dx = wx - cam.eye[0], dy = wy - cam.eye[1], dz = wz - cam.eye[2];
        const zc = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
        if (zc < 40) continue;
        const sx = cam.cx + cam.f * (dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2]) / zc;
        const sy = cam.cy - cam.f * (dx * cam.upv[0] + dy * cam.upv[1] + dz * cam.upv[2]) / zc;
        const weight = (0.42 + 0.61 * far) * (0.56 + 0.44 * heat);
        let ink;
        if (j === 0 || j === rows) ink = j === 0 ? GILT : COPPER;
        else {
          const pr = (565 / 255) * (1 - v) + (276 / 255) * v;
          const pg = (312 / 255) * (1 - v) + (51 / 255) * v;
          const pb = (89 / 255) * (1 - v) + (11 / 255) * v;
          const s2 = flame * pleat * flicker * 0.62;
          ink = [pr * s2, pg * s2, pb * s2];
        }
        const g = weight * 1.15;
        splatGlyph(img, grid, (sx / cw) | 0, (sy / ch) | 0, ink[0] * g, ink[1] * g, ink[2] * g, 1.0, frame);
      }
    }
    const hdx = hub[0] - cam.eye[0], hdy = hub[1] - cam.eye[1], hdz = hub[2] - cam.eye[2];
    const hz = hdx * cam.fwd[0] + hdy * cam.fwd[1] + hdz * cam.fwd[2];
    if (hz > 40) {
      const hsx = cam.cx + cam.f * (hdx * cam.right[0] + hdy * cam.right[1] + hdz * cam.right[2]) / hz;
      const hsy = cam.cy - cam.f * (hdx * cam.upv[0] + hdy * cam.upv[1] + hdz * cam.upv[2]) / hz;
      const base = radius * cam.f / hz;
      const glows = [[2.37, 0.30, 0.11, 0.016], [1.27, 0.45, 0.24, 0.055]];
      for (const [rm, gr, gg, gb] of glows) {
        const rr = base * rm;
        const y0 = Math.max(0, ((hsy - rr * 2.2) / ch) | 0), y1 = Math.min(grid.rows, ((hsy + rr * 2.2) / ch) | 0);
        const x0 = Math.max(0, ((hsx - rr * 2.2) / cw) | 0), x1 = Math.min(grid.cols, ((hsx + rr * 2.2) / cw) | 0);
        for (let gy2 = y0; gy2 < y1; gy2++) {
          for (let gx2 = x0; gx2 < x1; gx2++) {
            const px2 = (gx2 + 0.5) * cw - hsx, py2 = (gy2 + 0.5) * ch - hsy;
            const q2 = (px2 * px2 + py2 * py2) / (rr * rr * 0.9);
            if (q2 > 8) continue;
            const a = fastExpNeg(q2) * flicker * heat * 6.0;
            if (a > 0.012) splatGlyph(img, grid, gx2, gy2, gr * a, gg * a, gb * a, 1.0, frame);
          }
        }
      }
    }
  }
}

const BCX = 0, BCY = 300, BCZ = 0, BR = 520;
const NB = (() => { try { return new URLSearchParams(location.search).has('nb'); } catch (e) { return false; } })();

let _IMG = null;
export function renderSceneRay(t, frame) {
  const cam = camera(t);
  const az0 = Math.atan2(cam.eye[2], cam.eye[0]);
  const grid = GRID_FINE;
  const { cw, ch, cols, rows } = grid;
  if (!_IMG || _IMG.length !== SCENE_H * W * 3) _IMG = new Float32Array(SCENE_H * W * 3);
  const img = _IMG;
  img.fill(0);
  INKN = 0;
  const BLK = 3;
  const cw2 = Math.ceil(cols / BLK);
  const cbuf = new Float32Array(cw2 * Math.ceil(rows / BLK) * 3);

  const warm = 0.10 + 0.60 * ease(seg(t, 7.0, 10.0));
  const purple = 0.22 + 0.95 * ease(seg(t, 5.4, 8.6));
  let glow = 0.16 + 0.84 * ease(seg(t, 1.5, 3.4));
  if (t < 1.5) glow = 0.10 + 0.5 * ease(seg(t, 0.3, 1.5));
  background4(t, {
    cx: 0.5, cy: 0.38 - 0.03 * ease(seg(t, 6.0, 9.0)),
    glow, warm, purple, spread: 1.0 + 0.35 * ease(seg(t, 6.0, 9.0)),
  });

  const ex = cam.eye[0], ey = cam.eye[1], ez = cam.eye[2];
  const [fx, fy, fz] = cam.fwd, [rx, ry, rz] = cam.right, [ux, uy, uz] = cam.upv;
  const f = cam.f, ccx = cam.cx, ccy = cam.cy;

  for (let gy = 0; gy < rows; gy++) {
    const sy = (gy + 0.5) * ch;
    for (let gx = 0; gx < cols; gx++) {
      if ((gx % BLK) || (gy % BLK)) continue;   // march one cell per BLKxBLK block, fill after
      const sx = (gx + 0.5) * cw;
      // ray direction
      const ax = (sx - ccx) / f, ay = -(sy - ccy) / f;
      let dx = fx + rx * ax + ux * ay;
      let dy = fy + ry * ax + uy * ay;
      let dz = fz + rz * ax + uz * ay;
      const dn = Math.hypot(dx, dy, dz);
      dx /= dn; dy /= dn; dz /= dn;

      // march inside a bounding cylinder around the tower only
      const ox = ex, oz = ez;
      const a2 = dx * dx + dz * dz;
      let t0 = 0, t1 = 8000;
      if (a2 > 1e-6) {
        const b2 = ox * dx + oz * dz;
        const c2 = ox * ox + oz * oz - 250 * 250;
        const d2 = b2 * b2 - a2 * c2;
        if (d2 < 0) continue;
        const s2 = Math.sqrt(d2);
        t0 = Math.max(0, (-b2 - s2) / a2);
        t1 = (-b2 + s2) / a2;
      }
      if (dy > 1e-6) { t0 = Math.max(t0, (-100 - ey) / dy); t1 = Math.min(t1, (705 - ey) / dy); }
      else if (dy < -1e-6) { t0 = Math.max(t0, (705 - ey) / dy); t1 = Math.min(t1, (-100 - ey) / dy); }
      else if (ey < -100 || ey > 705) continue;
      if (t1 <= t0) continue;
      let tt = t0, tEnd = t1;
      let hit = 0, mat = 0;
      for (let step = 0; step < 26 && tt < tEnd; step++) {
        const px = ex + dx * tt, py = ey + dy * tt, pz = ez + dz * tt;
        const r = scene(px, py, pz, t);
        if (r[0] < 1.2) { hit = 1; mat = r[1]; break; }
        tt += Math.max(4.0, r[0] * 1.5);
      }
      if (!hit) continue;

      const px = ex + dx * tt, py = ey + dy * tt, pz = ez + dz * tt;
      const n = normalAt(px, py, pz, t);
      let c, emis = 0;
      const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const amb = 0.55 + 0.32 * clamp(n[1], 0, 1);
      let lum = (amb + 1.05 * diff) * 1.25;
      const ang = Math.atan2(pz, px);

      if (mat === 1) {
        // tiled roof: 8 sectors x 9 rows, gold on the tile edges
        const vy = (py - RY0) / (RY1 - RY0);
        if (vy > 0.02 && vy < 0.98 && py < RY1 - 6) {
          const sect = 8, sa = ((ang + Math.PI) / (2 * Math.PI)) * sect;
          const secI = Math.floor(sa), secF = sa - secI;
          const rowH = 1 / 9, rowI = Math.floor(vy / rowH), rowF = vy / rowH - rowI;
          const jitter = (hash(secI, rowI, 11) % 100) / 100;
          c = [0.30 + 0.10 * jitter, 0.30 + 0.10 * jitter, 0.62 + 0.16 * jitter];
          lum = 0.85 + 0.45 * jitter;
          if (secF < 0.10 || secF > 0.92 || rowF < 0.14) { c = [1.0, 0.82, 0.42]; lum = 1.5; }
        } else { c = [1.0, 0.82, 0.42]; lum = 1.5; }
      } else if (mat === 2) {
        // base: mossy stone. Moss and flowers only on up-facing surfaces, stone on the sides
        const m = (hash(Math.round(px / 6), Math.round(py / 6) + 97, Math.round(pz / 6)) % 1000) / 1000;
        const up = clamp(n[1], 0, 1);
        if (py < -118) {
          // stone lip along the bottom edge of the base
          c = [0.30, 0.28, 0.26];
          lum *= 0.55 + 0.35 * m;
        } else if (up > 0.42 || m > 0.72) {
          c = [0.24 + 0.16 * m, 0.40 + 0.18 * m, 0.16 + 0.10 * m];
          lum *= 0.80 + 0.45 * m;
          if (m > 0.962) { c = [0.98, 0.52, 0.62]; lum *= 1.5; }
          else if (m > 0.94) { c = [0.92, 0.30, 0.44]; lum *= 1.3; }
          else if (m > 0.905) { c = [0.55, 0.70, 0.30]; lum *= 1.15; }
        } else {
          c = [0.34, 0.31, 0.28];
          lum *= 0.62 + 0.30 * m;
        }
      } else if (mat === 3) {
        // hair strands: alternating bright and dark ribbons with a wave
        const strand = Math.sin(px * 0.22 + py * 0.045 + Math.sin(py * 0.03) * 3.2);
        c = HAIRC;
        lum = 1.15 + 0.75 * Math.max(0, strand) + 0.35 * Math.max(0, -strand);
      } else if (mat === 5) {
        // paper: warm cream with a faint laid texture and gold fore-edge
        const g = (hash(Math.round(px / 7), Math.round(py / 7), Math.round(pz / 7)) % 100) / 100;
        c = [0.80, 0.72, 0.56];
        lum = 0.72 + 0.42 * g;
        if (Math.abs(py - (-180)) > 60) { c = [0.92, 0.78, 0.50]; lum = 1.05 + 0.2 * g; }
      } else if (mat === 6) {
        // leather cover: deep violet with a gold rule
        c = [0.26, 0.20, 0.36];
        lum = 0.85;
        const rule = Math.abs(Math.abs(px) - 316) - 11;
        if (rule < 0) { c = [1.0, 0.80, 0.38]; lum = 1.35; }
      } else if (mat === 7) {
        c = [1.0, 0.80, 0.36];
        lum = 1.55 + 0.35 * Math.sin(py * 0.05 + t * 2.0);
      } else if (mat === 8) {
        c = [1.0, 0.78, 0.36]; lum = 2.9 + 0.45 * Math.sin(py * 0.09 + t * 1.5);
      } else if (mat === 9) {
        c = [0.22, 0.18, 0.15]; lum = 0.8;
      } else if (mat === 4) {
        c = LAMPC; lum = 1.7;
      } else {
        c = STONE; lum *= 0.95;
        if (py < LY0) {
          c = [0.30, 0.34, 0.22]; lum = 0.55;
          // vines climbing the shaft: the reel is heavily overgrown here
          const n = (Math.sin(px * 0.11 + py * 0.06) + Math.sin(pz * 0.13 - py * 0.045) + Math.sin((px + pz) * 0.07 + py * 0.02)) / 3;
          const v = n + 0.22 * Math.sin(py * 0.5 + px * 0.2);
          if (v > 0.22) { c = [0.24, 0.42, 0.18]; lum = 0.95 + 0.35 * v; }
          if (v > 0.50) { c = [0.33, 0.55, 0.24]; lum = 1.05; }
          const fl = hash(Math.round(px / 9), Math.round(py / 9), Math.round(pz / 9)) % 100;
          if (v > 0.24 && fl < 6) { c = [0.95, 0.45, 0.60]; lum = 1.5; }
        }
      }

      if (mat === 0 && py > LY0 && py < LY1 && pz > -1e9) {
        // three arched windows across the front of the lantern, gold light inside
        let dAng = ang - az0;
        if (dAng > Math.PI) dAng -= 2 * Math.PI;
        if (dAng < -Math.PI) dAng += 2 * Math.PI;
        const u = dAng / (Math.PI / 2);
        let du = u, hw = 0.44, best = 9;
        for (const [cu, w] of [[0, 0.44], [-0.72, 0.19], [0.72, 0.19]]) {
          const d0 = u - cu;
          if (Math.abs(d0) / w < best) { best = Math.abs(d0) / w; du = d0; hw = w; }
        }
        const vy = (py - LY0) / (LY1 - LY0);
        const top = 0.60 + 0.33 * Math.sqrt(Math.max(0, 1 - Math.pow(du / hw, 2)));
        if (Math.abs(du) < hw && vy < top && vy > 0.14) {
          const edge = Math.min(1, Math.min(top - vy, (hw - Math.abs(du)) / hw) * 7);
          const grad = 0.5 + 0.8 * (1 - Math.abs(du) / hw) * (0.5 + 0.5 * vy);
          c = [1.0, 0.72, 0.30];
          lum = 1.25 + 1.9 * grad + 0.7 * edge;
          // slim figure standing in the middle window
          if (hw > 0.3) {
            const figW = 0.075, figTop = 0.50, figBot = 0.16;
            const headD = Math.hypot((du) / 0.070, (vy - 0.53) / 0.085);
            if ((Math.abs(du) < figW && vy > figBot && vy < figTop) || headD < 1) {
              c = [0.30, 0.15, 0.06]; lum = 0.55;
            }
          }
          if (Math.abs(Math.sin(du * 26)) > 0.94 || Math.abs(Math.sin(vy * 52)) > 0.95) {
            c = [0.82, 0.56, 0.22]; lum = 1.1;
          }
        } else {
          c = [0.36, 0.31, 0.25]; lum *= 0.85;
        }
      }

      const ci = (Math.floor(gy / BLK) * cw2 + Math.floor(gx / BLK)) * 3;
      cbuf[ci] = c[0] * lum; cbuf[ci + 1] = c[1] * lum; cbuf[ci + 2] = c[2] * lum;
    }
  }
  // fill every glyph cell from the 2x2 block colour, each with its own glyph
  for (let gy = 0; gy < rows; gy++) {
    const gy2 = Math.floor(gy / BLK) * cw2;
    for (let gx = 0; gx < cols; gx++) {
      const ci = (gy2 + Math.floor(gx / BLK)) * 3;
      const cr = cbuf[ci], cg = cbuf[ci + 1], cb = cbuf[ci + 2];
      if (cr + cg + cb < 1e-4) continue;
      const g = hash(gx, gy, frame) % NC;
      const off = grid.offs[g], wt = grid.wts[g];
      const base = (gy * ch) * W + gx * cw;
      for (let k = 0; k < off.length; k++) {
        const i = base + off[k];
        const p = i * 3, w = wt[k];
        img[p] += w * cr; img[p + 1] += w * cg; img[p + 2] += w * cb;
        inkPush(i);
      }
    }
  }
  drawLanterns(img, cam, t, frame, grid);
  if (!NB) bloom(img, 0.90, [0.30, 0.24, 0.0]);
  return img;
}

// Draw the glyph ink on top of the background the band fill already wrote: only
// the listed pixels are touched, so the per-frame pixel count is the ink, not the frame.
export function inkPass(data) {
  const u32 = new Uint32Array(data.buffer);
  const img = _IMG;
  const n = INKN, Wq = W, qw = QW, bg4 = BG4, gl4 = GLOW4;
  for (let k = 0; k < n; k++) {
    const i = INKP[k];
    const y = (i / Wq) | 0, x = i - y * Wq;
    const q = (((y >> 2) * qw) + (x >> 2)) * 3;
    const br = bg4[q] * 255 + gl4[q] * 255;
    const bgc = bg4[q + 1] * 255 + gl4[q + 1] * 255;
    const bb = bg4[q + 2] * 255 + gl4[q + 2] * 255;
    const p = i * 3;
    let r = img[p] * 255 + br;
    let g = img[p + 1] * 255 + bgc;
    let b = img[p + 2] * 255 + bb;
    r = r > 255 ? 255 : r; g = g > 255 ? 255 : g; b = b > 255 ? 255 : b;
    u32[i] = 0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
  }
}
