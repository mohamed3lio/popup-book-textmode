// SDF raymarch renderer: one ray per character cell, so every cell inside the
// silhouette gets a glyph (this is how the reference reel is built).
import { W, SCENE_H, GRID_FINE, background4, bloom } from './engine.js';
import { camera, ease, seg } from './timeline.js';
import { lanternList, seed } from './scene.js';

// Layout solved from the reel's pixel measurements (see MEASURE.md).
export const L = {
  TY1: 348, LY0: 348, LY1: 497,
  RY0: 497, RY1: 571,
  R0: 62, R1: 50,
  KR: 132, RR: 200,
  BASE_HX: 285, BASE_HZ: 195, BASE_HY: 150,
};
const { TY1, LY0, LY1, RY0, RY1, R0, R1, KR, RR, BASE_HX, BASE_HZ, BASE_HY } = L;

const NC = 94;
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
      const r = (8 + 19 * Math.pow(U, 1.3)) * rs;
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
  const vis = ease(seg(t, 3.30, 4.05)) * (1 - ease(seg(t, 7.7, 8.9)));
  if (vis <= 0.01) return [1e9, 5];
  const hy = -180;
  let best = 1e9, bm = 5;
  // spine
  const sp = sdBox(px, py - hy, pz, 330, 32, 26, 6);
  if (sp < best) { best = sp; bm = 6; }
  for (let si = 0; si < 2; si++) {
    const sgn = si === 0 ? 1 : -1;
    const a = mix(1.42, 0.14, openT) * sgn;      // folded -> flat
    const th = sgn * a;                          // inverse rotation about x
    const ly = (py - hy) * Math.cos(th) - pz * Math.sin(th);
    const lz = (py - hy) * Math.sin(th) + pz * Math.cos(th);
    const pages = sdBox(px, ly, lz - sgn * 150, 326, 22, 150, 5);
    if (pages < best) { best = pages; bm = 5; }
    const cover = sdBox(px, ly + 26, lz - sgn * 156, 344, 14, 156, 6);
    if (cover < best) { best = cover; bm = 6; }
    // page block edge (the fanned sheets read as a stack)
    const edge = sdBox(px, ly - 8, lz - sgn * 150, 316, 6, 142, 6);
    if (edge < best) { best = edge; bm = 6; }
  }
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

function towerSDF(px, py, pz, t) {
  let d = sdBox(px, py + BASE_HY - 30, pz, BASE_HX, BASE_HY, BASE_HZ, 74);
  let mat = 2;

  const shaft = sdCone(px, py - SHAFT_MID, pz, SHAFT_H, R0, R1);
  if (shaft < d) { d = shaft; mat = 0; }
  const keep = sdCone(px, py - KEEP_MID, pz, KEEP_H, KR, KR);
  if (keep < d) { d = keep; mat = 0; }
  const bandTop = Math.max(Math.abs(Math.hypot(px, pz) - (KR + 4)) - 6, Math.abs(py - (LY1 - 5)) - 5);
  if (bandTop < d) { d = bandTop; mat = 1; }
  const bandBot = Math.max(Math.abs(Math.hypot(px, pz) - (KR + 4)) - 6, Math.abs(py - (LY0 + 5)) - 5);
  if (bandBot < d) { d = bandBot; mat = 1; }

  // pagoda roof: concave profile built from stacked truncated cones
  const yA = RY0 + (RY1 - RY0) * 0.80, rA = RR * 0.20;
  const prof = (u) => RR * Math.pow(1 - Math.pow(u, 1.7), 0.62);
  const SEG = 5;
  for (let i = 0; i < SEG; i++) {
    const u0 = i / SEG, u1 = (i + 1) / SEG;
    const y0 = RY0 + (yA - RY0) * u0, y1 = RY0 + (yA - RY0) * u1;
    const c = sdCone(px, py - (y0 + y1) / 2, pz, (y1 - y0) / 2, prof(u0), Math.max(rA, prof(u1)));
    if (c < d) { d = c; mat = 1; }
  }
  const cap = sdEllipsoid(px, py - yA, pz, rA, (RY1 - yA) * 0.85, rA);
  if (cap < d) { d = cap; mat = 1; }
  const spire = sdCone(px, py - (RY1 + 26), pz, 38, 7, 1);
  if (spire < d) { d = spire; mat = 1; }
  const er = Math.hypot(px, pz) - (RR + 20);
  const ey2 = Math.abs(py - (RY0 + 4)) - 11;
  const eaveD = Math.max(er, ey2);
  if (eaveD < d) { d = eaveD; mat = 1; }

  const HC = hairChain();
  for (let k = 0; k < HC.length; k++) {
    const H = HC[k];
    for (let i = 0; i < H.length - 1; i++) {
      const a = H[i], b = H[i + 1];
      const c = sdCapsule(px, py, pz, a[0], a[1], a[2], b[0], b[1], b[2], (a[3] + b[3]) * 0.5);
      if (c < d) { d = c; mat = 3; }
    }
  }

  const L = lanterns();
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    const born = 6.6 + i * 0.28;
    const on = clamp((t - born) / 0.6, 0, 1);
    if (on <= 0) continue;
    const sc = l[3] * 1.35;
    const lx = l[0] * 1.1 + 8 * Math.sin(t * 0.8 + i), ly = l[1] + t * 3.2, lz = l[2];
    const c = sdBox(px - lx, py - ly, pz - lz, 15 * sc, 20 * sc, 15 * sc, 6);
    if (c < d) { d = c; mat = 4; }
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

export function renderSceneRay(t, frame) {
  const cam = camera(t);
  const grid = GRID_FINE;
  const { cw, ch, cols, rows } = grid;
  const img = new Float32Array(SCENE_H * W * 3);

  const warm = 0.10 + 0.60 * ease(seg(t, 7.0, 10.0));
  const purple = 0.22 + 0.95 * ease(seg(t, 5.4, 8.6));
  let glow = 0.16 + 0.84 * ease(seg(t, 1.5, 3.4));
  if (t < 1.5) glow = 0.10 + 0.5 * ease(seg(t, 0.3, 1.5));
  background4(t, {
    cx: 0.5, cy: 0.38 - 0.03 * ease(seg(t, 6.0, 9.0)),
    glow, warm, purple, spread: 1.0 + 0.35 * ease(seg(t, 6.0, 9.0)),
  });

  const LANT_POS = lanterns();
  const lx = new Float32Array(LANT_POS.length), ly = new Float32Array(LANT_POS.length);
  const lr = new Float32Array(LANT_POS.length), lw = new Float32Array(LANT_POS.length);
  for (let i = 0; i < LANT_POS.length; i++) {
    const l = LANT_POS[i];
    const born = 6.6 + i * 0.28;
    const on = clamp((t - born) / 0.6, 0, 1);
    const p = [l[0] * 1.1 + 8 * Math.sin(t * 0.8 + i), l[1] + t * 3.2, l[2]];
    const dxp = p[0] - cam.eye[0], dyp = p[1] - cam.eye[1], dzp = p[2] - cam.eye[2];
    const zc = dxp * cam.fwd[0] + dyp * cam.fwd[1] + dzp * cam.fwd[2];
    if (zc < 30) { lw[i] = 0; continue; }
    lx[i] = cam.cx + cam.f * (dxp * cam.right[0] + dyp * cam.right[1] + dzp * cam.right[2]) / zc;
    ly[i] = cam.cy - cam.f * (dxp * cam.upv[0] + dyp * cam.upv[1] + dzp * cam.upv[2]) / zc;
    lr[i] = 26 + 700 / zc;
    lw[i] = on;
  }
  const ex = cam.eye[0], ey = cam.eye[1], ez = cam.eye[2];
  const [fx, fy, fz] = cam.fwd, [rx, ry, rz] = cam.right, [ux, uy, uz] = cam.upv;
  const f = cam.f, ccx = cam.cx, ccy = cam.cy;

  for (let gy = 0; gy < rows; gy++) {
    const sy = (gy + 0.5) * ch;
    for (let gx = 0; gx < cols; gx++) {
      const sx = (gx + 0.5) * cw;
      // ray direction
      const ax = (sx - ccx) / f, ay = -(sy - ccy) / f;
      let dx = fx + rx * ax + ux * ay;
      let dy = fy + ry * ax + uy * ay;
      let dz = fz + rz * ax + uz * ay;
      const dn = Math.hypot(dx, dy, dz);
      dx /= dn; dy /= dn; dz /= dn;

      // march
      let tt = 0, hit = 0, mat = 0;
      for (let step = 0; step < 64; step++) {
        const px = ex + dx * tt, py = ey + dy * tt, pz = ez + dz * tt;
        const r = scene(px, py, pz, t);
        if (r[0] < 1.2) { hit = 1; mat = r[1]; break; }
        tt += Math.max(1.5, r[0] * 0.85);
        if (tt > 6000) break;
      }
      let halo = 0;
      for (let i = 0; i < lx.length; i++) {
        if (lw[i] <= 0) continue;
        const ddx = sx - lx[i], ddy = sy - ly[i];
        const d2 = ddx * ddx + ddy * ddy;
        const rr = lr[i];
        halo += lw[i] * Math.exp(-d2 / (rr * rr));
      }
      if (!hit) {
        if (halo > 0.16) {
          const g0 = hash(gx, gy, frame) % NC;
          const off0 = grid.offs[g0], wt0 = grid.wts[g0];
          const base0 = (gy * ch) * W + gx * cw;
          const h = Math.min(1.6, halo) * 0.55;
          for (let k = 0; k < off0.length; k++) {
            const p = (base0 + off0[k]) * 3, w = wt0[k];
            img[p] += w * 1.0 * h; img[p + 1] += w * 0.55 * h; img[p + 2] += w * 0.18 * h;
          }
        }
        continue;
      }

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
      } else if (mat === 4) {
        c = LAMPC; lum = 1.7;
      } else {
        c = STONE;
      }

      if (mat === 0 && py > LY0 && py < LY1) {
        // big arched opening on the front face with a warm interior and a figure
        let dang = ang - Math.PI / 2;
        if (dang > Math.PI) dang -= 2 * Math.PI;
        if (dang < -Math.PI) dang += 2 * Math.PI;
        const vy = (py - LY0) / (LY1 - LY0);
        const halfW = 0.55;
        const top = 0.58 + 0.22 * Math.sqrt(Math.max(0, 1 - Math.pow(dang / halfW, 2)));
        const inArch = Math.abs(dang) < halfW && vy < top && vy > 0.10;
        if (inArch) {
          const edge = Math.min(1, Math.min(top - vy, (halfW - Math.abs(dang)) / halfW) * 6);
          c = [1.0, 0.70, 0.30];
          lum = 1.35 + 0.35 * edge;
          // Rapunzel: a slim silhouette standing in the opening
          const figW = 0.10, figTop = 0.50, figBot = 0.14;
          const headD = Math.hypot((dang - 0.0) / 0.085, (vy - 0.55) / 0.075);
          if ((Math.abs(dang) < figW && vy > figBot && vy < figTop) || headD < 1) {
            c = [0.38, 0.20, 0.09]; lum = 0.70;
          }
          if (Math.abs(Math.sin(dang * 34)) > 0.93 || Math.abs(Math.sin(vy * 60)) > 0.95) {
            c = [0.85, 0.58, 0.24]; lum = 1.15;
          }
        } else {
          c = STONE; lum *= 0.95;
        }
      }

      const g = hash(gx, gy, frame) % NC;
      const off = grid.offs[g], wt = grid.wts[g];
      const base = (gy * ch) * W + gx * cw;
      const cr = c[0] * lum, cg = c[1] * lum, cb = c[2] * lum;
      for (let k = 0; k < off.length; k++) {
        const p = (base + off[k]) * 3, w = wt[k];
        img[p] += w * cr; img[p + 1] += w * cg; img[p + 2] += w * cb;
      }
    }
  }
  bloom(img, 0.90, [0.30, 0.24, 0.0]);
  return img;
}
