// Timeline, camera and frame assembly.
import { W, SCENE_H, Cam, rasterize, background4, bloom, GRID_FINE, GRID_BIG, BG4, GLOW4 } from './engine.js?v=5';
import * as S from './scene.js?v=5';

export const FPS = 30, DUR = 15.0, NF = Math.round(FPS * DUR);

export const ease = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
export const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const mul = (A, B) => { const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k = 0; k < 3; k++) s += A[i][k] * B[k][j]; C[i][j] = s; } return C; };
export function apply(P, R, off) {
  const n = P.length / 3, o = new Float32Array(n * 3);
  const o0 = off ? off[0] : 0, o1 = off ? off[1] : 0, o2 = off ? off[2] : 0;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    o[i * 3] = x * R[0][0] + y * R[1][0] + z * R[2][0] + o0;
    o[i * 3 + 1] = x * R[0][1] + y * R[1][1] + z * R[2][1] + o1;
    o[i * 3 + 2] = x * R[0][2] + y * R[1][2] + z * R[2][2] + o2;
  }
  return o;
}
export function rotAboutZ(P, ang, pivotX) {
  const c = Math.cos(ang), s = Math.sin(ang), n = P.length / 3, o = new Float32Array(P);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3] - pivotX, y = P[i * 3 + 1];
    o[i * 3] = x * c - y * s + pivotX;
    o[i * 3 + 1] = x * s + y * c;
  }
  return o;
}

// ---------------- camera ----------------
const KEYS = [
  [0.0, [0, 0, 1560], [0, 0, 0], 34.0],
  [2.4, [0, 0, 1480], [0, 0, 0], 34.0],
  [3.7, [0, 470, 2420], [0, -40, 0], 34.0],
  [4.4, [0, 560, 2260], [0, -40, 0], 34.0],
  [5.3, [0, 610, 2260], [0, 110, 0], 34.0],
  [6.3, [0, 380, 2450], [0, 240, 0], 18.5],
  [7.8, [0, 295, 2955], [0, 279, 0], 17.0],
  [9.6, [0, 291, 2900], [0, 287, 0], 17.0],
  [15.0, [14, 285, 2860], [0, 295, 0], 17.0],
];
export function camera(t) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [t0, e0, g0, f0] = KEYS[i], [t1, e1, g1, f1] = KEYS[i + 1];
    if (t >= t0 && t <= t1) {
      const k = ease((t - t0) / (t1 - t0));
      return new Cam(lerp(e0, e1, k), lerp(g0, g1, k), f0 + (f1 - f0) * k);
    }
  }
  const L = KEYS[KEYS.length - 1];
  return new Cam(L[1], L[2], L[3]);
}

// ---------------- static geometry ----------------
S.seed(7);
const DIAL = S.starDial(1.0);
const PLAT = S.platform();
const SHAFT = S.shaft();
const ROOM = S.lanternRoom();
const ROOF = S.roof();
const VINE = S.vines();
const FIG = S.figure();
const HAIR = S.hair();
const LANTERNS = S.lanternList();
const LANTERN_DATA = LANTERNS.map(([x, y, z, sc, ph]) => S.lanternPoints(x, y, z, sc, ph, 0.0));
S.seed(11);
const _n = 980;
const CLOUD_DIR = new Float32Array(_n * 3), CLOUD_R = new Float32Array(_n), CLOUD_W = new Float32Array(_n);
for (let i = 0; i < _n; i++) {
  const th = Math.acos(1 - 2 * S.rnd()), ph = S.rnd() * 2 * Math.PI;
  CLOUD_DIR[i * 3] = Math.sin(th) * Math.cos(ph);
  CLOUD_DIR[i * 3 + 1] = Math.cos(th);
  CLOUD_DIR[i * 3 + 2] = Math.sin(th) * Math.sin(ph);
  CLOUD_R[i] = 0.58 + 0.42 * Math.pow(S.rnd(), 0.7);
  CLOUD_W[i] = 0.3 + 0.7 * S.rnd();
}
S.seed(3);

function newBuf() { return { p: [], c: [], a: [] }; }
function add(buf, P, C, a = 1) {
  if (!P || !P.length) return;
  let cols = C;
  if (C.length === 3 && P.length > 3) {
    const n = P.length / 3; cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cols[i * 3] = C[0]; cols[i * 3 + 1] = C[1]; cols[i * 3 + 2] = C[2]; }
  }
  const n = P.length / 3, al = new Float32Array(n).fill(a);
  buf.p.push(P); buf.c.push(cols); buf.a.push(al);
}
const cat = (list) => { let n = 0; for (const a of list) n += a.length; const o = new Float32Array(n); let k = 0; for (const a of list) { o.set(a, k); k += a.length; } return o; };

// ---------------- book ----------------
export function bookTransform(t) {
  const k = ease(seg(t, 3.45, 5.15));
  const angX = (-76 + (-9 + 76) * k) * Math.PI / 180;
  const angY = (-22 * (1 - k)) * Math.PI / 180;
  const R = mul(rotX(angX), rotY(angY));
  const off = [108 + 127 * k, 120 + (-68 - 120) * k, 0];
  return { R, off, k };
}

function coverSheet(y0, flip, seedRnd) {
  const P = S.grid([S.SPINE_X, y0, -S.BH / 2], [S.BW, 0, 0], [0, 0, S.BH], 62, 76);
  const n = P.length / 3, C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = (P[i * 3] - S.SPINE_X) / S.BW, z = (P[i * 3 + 2] + S.BH / 2) / S.BH;
    const ex = Math.min(Math.min(x, 1 - x), Math.min(z, 1 - z));
    const g = S.rnd();
    let c = S.CALF, l = 0.55 + 0.4 * g;
    if (ex < 0.030 && ex > 0.012) { c = S.GILT; l = 0.7 + 0.4 * g; }
    C[i * 3] = c[0] * l; C[i * 3 + 1] = c[1] * l; C[i * 3 + 2] = c[2] * l;
  }
  const Q = Math.abs(flip) > 0.01 ? rotAboutZ(P, flip * Math.PI / 180, S.SPINE_X) : P;
  return { p: Q, c: C };
}

function pageSheet(ang, y) {
  const P = S.grid([S.SPINE_X + 26, 0, -S.BH / 2 + 34], [S.BW - 52, 0, 0], [0, 0, S.BH - 68], 44, 54);
  const n = P.length / 3, C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = (P[i * 3] - S.SPINE_X - 26) / (S.BW - 52);
    P[i * 3 + 1] += Math.sin(x * Math.PI) * 6;
    const g = S.rnd();
    const tex = 0.62 + 0.38 * (0.5 + 0.5 * g);
    let c = [0.82, 0.71, 0.47], l = tex;
    if (Math.abs(Math.sin(P[i * 3 + 2] * 0.42)) > 0.90 && x > 0.10 && x < 0.90) { c = [0.34, 0.28, 0.20]; l = 0.85 + 0.3 * g; }
    if (x > 0.955) { c = S.GILT; l = 0.55 + 0.35 * g; }
    C[i * 3] = c[0] * l; C[i * 3 + 1] = c[1] * l; C[i * 3 + 2] = c[2] * l;
  }
  const Q = rotAboutZ(P, ang, S.SPINE_X);
  for (let i = 0; i < n; i++) Q[i * 3 + 1] += y;
  return { p: Q, c: C };
}

function medallion(buf, R, off, flip) {
  const n = DIAL.p.length / 3, D = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    D[i * 3] = DIAL.p[i * 3] * 0.72 + S.SPINE_X + S.BW / 2;
    D[i * 3 + 1] = 4.4;
    D[i * 3 + 2] = DIAL.p[i * 3 + 1] * 0.72;
  }
  const Q = Math.abs(flip) > 0.01 ? rotAboutZ(D, flip * Math.PI / 180, S.SPINE_X) : D;
  add(buf, apply(Q, R, off), DIAL.c);
}

export function bookPoints(t, buf) {
  const { R, off, k } = bookTransform(t);
  const SX = S.SPINE_X;
  const Pb = coverSheet(-S.BD + 1, 0), Pf = coverSheet(0, 178 * k);
  const left = [], right = [];
  for (let i = 0; i < 14; i++) {
    const kk = ease(Math.min(1, Math.max(0, (k - i * 0.016) / 0.62)));
    left.push([(1.5 + (177 - i * 0.5) * kk) * Math.PI / 180, 2.2 + i * 0.85]);
    right.push([(0.6 + i * 0.45) * Math.PI / 180, 2.2 + i * 0.85]);
  }
  const pagesFirst = k >= 0.30;
  if (pagesFirst) {
    add(buf, apply(Pb.p, R, off), Pb.c);
    add(buf, apply(Pf.p, R, off), Pf.c);
    medallion(buf, R, off, 178 * k);
  }
  for (const [ang, y] of right) { const s = pageSheet(ang, y); add(buf, apply(s.p, R, off), s.c); }
  for (const [ang, y] of left) { const s = pageSheet(ang, y); add(buf, apply(s.p, R, off), s.c); }
  if (!pagesFirst) {
    add(buf, apply(Pb.p, R, off), Pb.c);
    add(buf, apply(Pf.p, R, off), Pf.c);
    medallion(buf, R, off, 178 * k);
  }
  if (k > 0.25) {
    const m = 90, G = new Float32Array(m * 3), GC = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) {
      const z = -S.BH / 2 + 34 + (S.BH - 68) * i / (m - 1);
      G[i * 3] = S.SPINE_X + 2; G[i * 3 + 1] = 3.4; G[i * 3 + 2] = z;
      const l = 0.7 + 0.6 * S.rnd();
      GC[i * 3] = 0.05 * l; GC[i * 3 + 1] = 0.05 * l; GC[i * 3 + 2] = 0.13 * l;
    }
    add(buf, apply(G, R, off), GC, Math.min(1, (k - 0.25) / 0.4));
  }
  if (k > 0.5) {
    const wf = (k - 0.5) / 0.5, n = 5200, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const rr = Math.sqrt(S.rnd()), a = S.rnd() * 2 * Math.PI;
      const x = rr * Math.cos(a) * 200 + SX + S.BW / 2, z = rr * Math.sin(a) * 140;
      const rip = Math.sin(x * 0.055 + t * 1.7) * Math.cos(z * 0.05 - t * 1.2);
      P[i * 3] = x; P[i * 3 + 1] = 2.2 + rip * 1.4; P[i * 3 + 2] = z;
      const l = 0.45 + 0.55 * S.rnd();
      const w = Math.max(0, rip) * 0.05;
      C[i * 3] = 0.12 * l + w * 0.3; C[i * 3 + 1] = 0.20 * l + w * 0.6; C[i * 3 + 2] = 0.42 * l + w;
    }
    add(buf, apply(P, R, off), C, wf);
  }
}

// ---------------- intro ----------------
export function introPoints(t, buf, big) {
  if (t > 4.2) return;
  if (t >= 0.30 && t < 3.70) {
    const g = ease(seg(t, 0.32, 1.05));
    const fade = 1 - ease(seg(t, 2.45, 3.55));
    const rad = 26 + 330 * g, spin = t * 0.5;
    const Rs = mul(rotY(spin), rotX(0.22 * Math.sin(t * 0.6)));
    const n = _n, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    const warm = ease(seg(t, 0.95, 1.9));
    for (let i = 0; i < n; i++) {
      const r = CLOUD_R[i] * rad;
      const x = CLOUD_DIR[i * 3] * r, y = CLOUD_DIR[i * 3 + 1] * r, z = CLOUD_DIR[i * 3 + 2] * r;
      P[i * 3] = x * Rs[0][0] + y * Rs[1][0] + z * Rs[2][0];
      P[i * 3 + 1] = x * Rs[0][1] + y * Rs[1][1] + z * Rs[2][1];
      P[i * 3 + 2] = x * Rs[0][2] + y * Rs[1][2] + z * Rs[2][2];
      const w = CLOUD_W[i];
      const br = 0.66 + 0.32 * w, bg = 0.66 + 0.32 * w, bb = 0.70 + 0.30 * w;
      const cr = 0.34 + 0.22 * w, cg = 0.22 + 0.16 * w, cb = 0.66 + 0.34 * w;
      C[i * 3] = br * (1 - warm) + cr * warm;
      C[i * 3 + 1] = bg * (1 - warm) + cg * warm;
      C[i * 3 + 2] = bb * (1 - warm) + cb * warm;
    }
    add(big, P, C, 1.0);
    const al = big.a[big.a.length - 1];
    for (let i = 0; i < n; i++) al[i] *= (0.55 + 0.55 * CLOUD_W[i]) * fade * (0.25 + 0.75 * g);
    if (t > 0.95) {
      const cg = ease(seg(t, 0.95, 1.95)), nr = 1400;
      const Q = new Float32Array(nr * 3), CC = new Float32Array(nr * 3);
      for (let i = 0; i < nr; i++) {
        const th = Math.acos(1 - 2 * S.rnd()), ph = S.rnd() * 2 * Math.PI;
        const rr = Math.sqrt(S.rnd()) * 96 * cg;
        Q[i * 3] = Math.sin(th) * Math.cos(ph) * rr;
        Q[i * 3 + 1] = Math.cos(th) * rr * 0.92;
        Q[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * rr;
        const l = 1.25 + 0.75 * S.rnd();
        CC[i * 3] = S.AMBER_L[0] * l; CC[i * 3 + 1] = S.AMBER_L[1] * l; CC[i * 3 + 2] = S.AMBER_L[2] * l;
      }
      add(buf, Q, CC);
    }
    if (t >= 1.80 && t < 2.55) {
      const bg_ = ease(seg(t, 1.82, 2.02)) * (1 - ease(seg(t, 2.18, 2.55)));
      for (let i = 0; i < 20; i++) {
        const a = 2 * Math.PI * i / 20 + (S.rnd() - 0.5) * 0.1;
        const m = 34, Q = new Float32Array(m * 3), CC = new Float32Array(m * 3);
        for (let j = 0; j < m; j++) {
          const u = j / (m - 1), rr = 60 + (330 * bg_ - 60) * u;
          const w = 6 * (1 - rr / (340 * bg_ + 1e-6));
          Q[j * 3] = rr * Math.cos(a) + w * -Math.sin(a);
          Q[j * 3 + 1] = rr * Math.sin(a) * 0.96 + w * Math.cos(a);
          Q[j * 3 + 2] = 4;
          const l = 1.5;
          CC[j * 3] = S.AMBER_L[0] * l; CC[j * 3 + 1] = S.AMBER_L[1] * l; CC[j * 3 + 2] = S.AMBER_L[2] * l;
        }
        add(buf, Q, CC);
      }
    }
  }
  if (t >= 2.05 && t < 4.30) {
    const f = ease(seg(t, 2.05, 2.85));
    const fade = 1 - ease(seg(t, 3.60, 4.25));
    const sc = 0.45 + 0.80 * f;
    const ang = 0.30 * (1 - f) + 0.05 * Math.sin(t * 1.2);
    const P = rotAboutZ(DIAL.p.map ? DIAL.p : DIAL.p, 0, 0);
    const Q = new Float32Array(DIAL.p.length);
    const c = Math.cos(ang), s = Math.sin(ang);
    for (let i = 0; i < DIAL.p.length / 3; i++) {
      const x = DIAL.p[i * 3] * sc, y = DIAL.p[i * 3 + 1] * sc;
      Q[i * 3] = x * c - y * s; Q[i * 3 + 1] = x * s + y * c; Q[i * 3 + 2] = DIAL.p[i * 3 + 2] * sc;
    }
    add(buf, Q, DIAL.c, fade);
    if (t > 2.15) {
      const nr = 2000, R2 = new Float32Array(nr * 3), C2 = new Float32Array(nr * 3);
      for (let i = 0; i < nr; i++) {
        const rr = Math.sqrt(S.rnd()) * 168 * sc, a = S.rnd() * 2 * Math.PI;
        R2[i * 3] = rr * Math.cos(a); R2[i * 3 + 1] = rr * Math.sin(a); R2[i * 3 + 2] = -8;
        const l = 0.45 + 0.55 * S.rnd();
        C2[i * 3] = 0.34 * l; C2[i * 3 + 1] = 0.20 * l; C2[i * 3 + 2] = 0.62 * l;
      }
      add(buf, R2, C2, fade * 0.85);
    }
  }
}

// ---------------- pop-up ----------------
export function popupPoints(t, buf) {
  if (t < 5.28) return;
  const rise = ease(seg(t, 5.28, 6.10));
  const grow = ease(seg(t, 5.95, 7.45));
  const room = ease(seg(t, 7.35, 8.25));
  const rf = ease(seg(t, 7.85, 8.85));
  const fig = ease(seg(t, 8.85, 9.6));
  const hr = ease(seg(t, 9.1, 10.9));
  const off = [0, -150 + 150 * rise, 0];
  add(buf, apply(PLAT.p, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], off), PLAT.c);
  {
    const ylim = 8 + (S.TY1 + 30) * grow, m = [], C = [];
    for (let i = 0; i < SHAFT.p.length / 3; i++) if (SHAFT.p[i * 3 + 1] < ylim) m.push(i);
    const P = new Float32Array(m.length * 3), CC = new Float32Array(m.length * 3);
    m.forEach((i, j) => {
      P[j * 3] = SHAFT.p[i * 3]; P[j * 3 + 1] = Math.min(SHAFT.p[i * 3 + 1], ylim - 3); P[j * 3 + 2] = SHAFT.p[i * 3 + 2];
      CC[j * 3] = SHAFT.c[i * 3]; CC[j * 3 + 1] = SHAFT.c[i * 3 + 1]; CC[j * 3 + 2] = SHAFT.c[i * 3 + 2];
    });
    add(buf, apply(P, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], off), CC);
  }
  if (grow > 0.2) {
    const ylim2 = 8 + S.TY1 * Math.min(1, (grow - 0.2) / 0.7), m = [];
    for (let i = 0; i < VINE.p.length / 3; i++) if (VINE.p[i * 3 + 1] < ylim2) m.push(i);
    const P = new Float32Array(m.length * 3), CC = new Float32Array(m.length * 3);
    m.forEach((i, j) => { P[j * 3] = VINE.p[i * 3]; P[j * 3 + 1] = VINE.p[i * 3 + 1]; P[j * 3 + 2] = VINE.p[i * 3 + 2]; CC[j * 3] = VINE.c[i * 3]; CC[j * 3 + 1] = VINE.c[i * 3 + 1]; CC[j * 3 + 2] = VINE.c[i * 3 + 2]; });
    add(buf, apply(P, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], off), CC);
  }
  if (room > 0.02) {
    const top = S.LY0 + (S.LY1 - S.LY0 + 30) * room, m = [];
    for (let i = 0; i < ROOM.p.length / 3; i++) if (ROOM.p[i * 3 + 1] < top) m.push(i);
    const P = new Float32Array(m.length * 3), CC = new Float32Array(m.length * 3);
    m.forEach((i, j) => { P[j * 3] = ROOM.p[i * 3]; P[j * 3 + 1] = ROOM.p[i * 3 + 1]; P[j * 3 + 2] = ROOM.p[i * 3 + 2]; CC[j * 3] = ROOM.c[i * 3]; CC[j * 3 + 1] = ROOM.c[i * 3 + 1]; CC[j * 3 + 2] = ROOM.c[i * 3 + 2]; });
    add(buf, apply(P, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], off), CC);
  }
  if (rf > 0.02) {
    const Q = new Float32Array(ROOF.p);
    for (let i = 0; i < Q.length / 3; i++) Q[i * 3 + 1] = S.RY0 + (Q[i * 3 + 1] - S.RY0) * (0.12 + 0.88 * rf);
    add(buf, apply(Q, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], off), ROOF.c);
  }
  if (fig > 0.02) add(buf, apply(FIG.p, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], off), FIG.c, fig);
  if (hr > 0.02) {
    const m = [];
    for (let i = 0; i < HAIR.p.length / 3; i++) if (HAIR.p[i * 3 + 1] > 420 - 470 * hr) m.push(i);
    const P = new Float32Array(m.length * 3), CC = new Float32Array(m.length * 3);
    m.forEach((i, j) => { P[j * 3] = HAIR.p[i * 3]; P[j * 3 + 1] = HAIR.p[i * 3 + 1]; P[j * 3 + 2] = HAIR.p[i * 3 + 2]; CC[j * 3] = HAIR.c[i * 3]; CC[j * 3 + 1] = HAIR.c[i * 3 + 1]; CC[j * 3 + 2] = HAIR.c[i * 3 + 2]; });
    add(buf, apply(P, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], off), CC);
  }
  for (let i = 0; i < LANTERNS.length; i++) {
    const [x, y, z, sc, ph] = LANTERNS[i];
    const tOn = 6.45 + i * 0.26;
    if (t < tOn) continue;
    const a = ease(seg(t, tOn, tOn + 0.55));
    const L = LANTERN_DATA[i];
    const P = new Float32Array(L.p);
    const dy = 8 * Math.sin(t * 0.8 + ph) + off[1] * rise, dx = 4 * Math.sin(t * 0.35 + ph * 1.7);
    for (let k = 0; k < P.length / 3; k++) { P[k * 3] += dx; P[k * 3 + 1] += dy; }
    add(buf, P, L.c, a);
  }
  if (t > 7.0) {
    const ne = 380, P = new Float32Array(ne * 3), C = new Float32Array(ne * 3), A = new Float32Array(ne);
    const ef = ease(seg(t, 7.0, 8.0));
    for (let i = 0; i < ne; i++) {
      const sp = 0.2 + 0.8 * S.rnd(), r = 120 + 300 * S.rnd(), a0 = S.rnd() * 2 * Math.PI;
      const y = ((t * 30 * sp + S.rnd() * 500) % 540) - 30 + off[1];
      P[i * 3] = r * Math.cos(a0); P[i * 3 + 1] = y; P[i * 3 + 2] = r * Math.sin(a0) * 0.7 - 40;
      const l = 1.0 + 0.7 * sp;
      C[i * 3] = S.AMBER[0] * l; C[i * 3 + 1] = S.AMBER[1] * l; C[i * 3 + 2] = S.AMBER[2] * l;
      A[i] = Math.min(1, Math.max(0, 1 - Math.abs(y - off[1] - 240) / 340)) * ef;
    }
    buf.p.push(P); buf.c.push(C); buf.a.push(A);
  }
}

// ---------------- frame ----------------
export function renderScene(t, frame) {
  const buf = newBuf(), big = newBuf();
  introPoints(t, buf, big);
  if (t > 3.4) bookPoints(t, buf);
  popupPoints(t, buf);
  const cam = camera(t);
  const warm = 0.10 + 0.60 * ease(seg(t, 7.0, 10.0));
  const purple = 0.22 + 0.95 * ease(seg(t, 5.4, 8.6));
  let glow = 0.16 + 0.84 * ease(seg(t, 1.5, 3.4));
  if (t < 1.5) glow = 0.10 + 0.5 * ease(seg(t, 0.3, 1.5));
  background4(t, {
    cx: 0.5, cy: 0.38 - 0.03 * ease(seg(t, 6.0, 9.0)),
    glow, warm, purple, spread: 1.0 + 0.35 * ease(seg(t, 6.0, 9.0)),
  });
  let img = null;
  if (buf.p.length) img = rasterize(cat(buf.p), cat(buf.c), cat(buf.a), cam, frame, GRID_FINE, 0.90);
  if (big.p.length) {
    const rb = rasterize(cat(big.p), cat(big.c), cat(big.a), cam, frame, GRID_BIG, 1.0);
    if (img) addBuf(img, rb); else img = rb;
  }
  if (!img) img = new Float32Array(SCENE_H * W * 3);
  bloom(img, 0.90, [0.30, 0.24, 0.0]);
  return img;
}
function addBuf(a, b) { for (let i = 0; i < a.length; i++) a[i] += b[i]; return a; }
