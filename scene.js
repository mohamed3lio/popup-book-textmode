// Procedural geometry for the pop-up book, as point clouds on the character grid.
export const GILT = [0.95, 0.76, 0.34], FOIL = [0.80, 0.62, 0.28], GOLD_DEEP = [0.55, 0.36, 0.10];
export const CALF = [0.16, 0.17, 0.42], CALF_L = [0.27, 0.28, 0.62];
export const MOSS = [0.24, 0.42, 0.18], MOSS_L = [0.48, 0.66, 0.30];
export const STONE = [0.46, 0.42, 0.37], STONE_D = [0.20, 0.18, 0.16];
export const PINK = [0.95, 0.70, 0.78], AMBER = [1.00, 0.58, 0.20], AMBER_L = [1.00, 0.86, 0.50];
export const DARK = [0.035, 0.030, 0.040], HAIR = [1.00, 0.80, 0.34];

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let RND = mulberry32(7);
export function seed(s) { RND = mulberry32(s); }
export function nz(n) { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = RND(); return a; }
export function rnd() { return RND(); }

export function grid(p0, du, dv, nu, nv) {
  const p = new Float32Array(nu * nv * 3);
  let k = 0;
  for (let j = 0; j < nv; j++) {
    const b = nv === 1 ? 0 : j / (nv - 1);
    for (let i = 0; i < nu; i++) {
      const a = nu === 1 ? 0 : i / (nu - 1);
      p[k++] = p0[0] + a * du[0] + b * dv[0];
      p[k++] = p0[1] + a * du[1] + b * dv[1];
      p[k++] = p0[2] + a * du[2] + b * dv[2];
    }
  }
  return p;
}
export function shade(base, light, extra) {
  const n = light.length, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const l = light[i];
    c[i * 3] = Math.min(3, base[0] * l + (extra ? extra[i * 3] : 0));
    c[i * 3 + 1] = Math.min(3, base[1] * l + (extra ? extra[i * 3 + 1] : 0));
    c[i * 3 + 2] = Math.min(3, base[2] * l + (extra ? extra[i * 3 + 2] : 0));
  }
  return c;
}
export function flat(base, n, l = 1) { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = base[0] * l; c[i * 3 + 1] = base[1] * l; c[i * 3 + 2] = base[2] * l; } return c; }
export const concat = (list) => { let n = 0; for (const a of list) n += a.length; const o = new Float32Array(n); let k = 0; for (const a of list) { o.set(a, k); k += a.length; } return o; };
export const cat3 = (xs, ys, zs) => { const n = xs.length, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = xs[i]; p[i * 3 + 1] = ys[i]; p[i * 3 + 2] = zs[i]; } return p; };

// ---------------- star dial ----------------
export function starDial(scale = 1, nring = 340) {
  const pts = [], cols = [];
  { const n = 2600, rr = nz(n), f = nz(n), P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(rr[i]) * 46 * scale, a = f[i] * 6.2831853;
      P[i * 3] = r * Math.cos(a); P[i * 3 + 1] = r * Math.sin(a);
      const l = 1.15 + 0.75 * (1 - r / (46 * scale + 1e-6));
      C[i * 3] = AMBER_L[0] * l; C[i * 3 + 1] = AMBER_L[1] * l; C[i * 3 + 2] = AMBER_L[2] * l;
    }
    pts.push(P); cols.push(C); }
  for (let i = 0; i < 16; i++) {
    const a = 2 * Math.PI * i / 16;
    for (const w0 of [-1, 1]) {
      const n = 30, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
      for (let j = 0; j < n; j++) {
        const u = j / (n - 1), rr = (44 + 118 * u) * scale, w = (7 * Math.pow(1 - u, 1.3) + 0.7) * scale * w0;
        P[j * 3] = rr * Math.cos(a) - w * Math.sin(a);
        P[j * 3 + 1] = rr * Math.sin(a) + w * Math.cos(a);
        const l = 0.85 + 0.5 * (1 - u);
        C[j * 3] = GILT[0] * l; C[j * 3 + 1] = GILT[1] * l; C[j * 3 + 2] = GILT[2] * l;
      }
      pts.push(P); cols.push(C);
    }
  }
  for (const [rf, nn] of [[0.56, 420], [0.74, 520], [0.80, 520]]) {
    for (let k = 0; k < 2; k++) {
      const P = new Float32Array(nn * 3), C = new Float32Array(nn * 3), r = rf * 150 * scale + k * 1.6 * scale;
      for (let i = 0; i < nn; i++) {
        const f = 2 * Math.PI * i / nn;
        P[i * 3] = r * Math.cos(f); P[i * 3 + 1] = r * Math.sin(f);
        const l = 0.7 + 0.5 * Math.sin(f * 9) ** 2;
        C[i * 3] = GILT[0] * l; C[i * 3 + 1] = GILT[1] * l; C[i * 3 + 2] = GILT[2] * l;
      }
      pts.push(P); cols.push(C);
    }
  }
  { const n = 24 * 6, P = new Float32Array(n * 3), C = flat(FOIL, n, 1.05);
    let k = 0;
    for (let i = 0; i < 24; i++) {
      const a = 2 * Math.PI * i / 24;
      for (let j = 0; j < 6; j++) {
        const rr = (0.98 + 0.02 * j / 5) * 150 * scale;
        P[k++] = rr * Math.cos(a); P[k++] = rr * Math.sin(a); P[k++] = 0;
      }
    }
    pts.push(P); cols.push(C); }
  return { p: concat(pts), c: concat(cols) };
}

// ---------------- book ----------------
export const BW = 470, BH = 600, BD = 26, SPINE_X = -BW / 2;
export const PW = 560, PD = 390, PT = 74;
export const TY0 = 0, TY1 = 330, LY0 = 330, LY1 = 470, RY0 = 470, RY1 = 655;
export const R0 = 108, R1 = 92;

export function platform() {
  const pts = [], cols = [];
  {
    const P = grid([-PW / 2, 0, -PD / 2], [PW, 0, 0], [0, 0, PD], 120, 90);
    const n = P.length / 3, C = new Float32Array(n * 3), keep = [];
    const jitter = nz(n * 3);
    for (let i = 0; i < n; i++) {
      const x = P[i * 3] / PW + 0.5, z = P[i * 3 + 2] / PD + 0.5;
      P[i * 3 + 1] = 7 * Math.sin(x * 22) * Math.cos(z * 17) + 5 * Math.sin(x * 51 + z * 33) + 4 * jitter[i];
      const r = Math.hypot(x - 0.5, (z - 0.5) * 0.75);
      const dens = 0.35 + 0.65 * Math.min(1, r * 3);
      if (jitter[n + i] > dens) continue;
      const g = jitter[n * 2 + i];
      let c = g > 0.45 ? MOSS_L : MOSS, l = 0.75 + 0.55 * jitter[n + (i * 7) % n];
      if (g > 0.965) { c = PINK; l = 1.0; }
      C[i * 3] = c[0] * l; C[i * 3 + 1] = c[1] * l; C[i * 3 + 2] = c[2] * l;
      keep.push(i);
    }
    const kp = new Float32Array(keep.length * 3), kc = new Float32Array(keep.length * 3);
    keep.forEach((i, j) => { kp[j * 3] = P[i * 3]; kp[j * 3 + 1] = P[i * 3 + 1]; kp[j * 3 + 2] = P[i * 3 + 2]; kc[j * 3] = C[i * 3]; kc[j * 3 + 1] = C[i * 3 + 1]; kc[j * 3 + 2] = C[i * 3 + 2]; });
    pts.push(kp); cols.push(kc);
  }
  { // grass tufts
    const nt = 2600, P = new Float32Array(nt * 3), C = new Float32Array(nt * 3);
    const u = nz(nt * 3);
    for (let i = 0; i < nt; i++) {
      const tx = (u[i] - 0.5) * PW, tz = (u[nt + i] - 0.5) * PD;
      const rr = Math.hypot(tx / PW, tz / PD);
      const m = u[nt * 2 + i] < Math.min(1, Math.max(0.15, rr * 2.2));
      P[i * 3] = tx; P[i * 3 + 1] = m ? 10 + 16 * u[(i * 13) % nt] : -999;
      P[i * 3 + 2] = tz;
      const l = 0.7 + 0.6 * u[(i * 17) % nt];
      C[i * 3] = MOSS_L[0] * l; C[i * 3 + 1] = MOSS_L[1] * l; C[i * 3 + 2] = MOSS_L[2] * l;
    }
    pts.push(P); cols.push(C);
  }
  for (const [p0, du, dv, nu, nv, l0] of [
    [[-PW / 2, 0, PD / 2], [PW, 0, 0], [0, -PT, 0], 130, 26, 0.7],
    [[-PW / 2, 0, -PD / 2], [0, 0, PD], [0, -PT, 0], 44, 26, 0.6]]) {
    const P = grid(p0, du, dv, nu, nv), n = P.length / 3, C = new Float32Array(n * 3), u = nz(n);
    for (let i = 0; i < n; i++) {
      const y = P[i * 3 + 1];
      const band = Math.abs(y + PT * 0.55) < 4 || Math.abs(y + PT * 0.18) < 2.5;
      const c = band ? GILT : CALF, l = band ? 0.75 + 0.3 * u[i] : l0 + 0.4 * u[i];
      C[i * 3] = c[0] * l; C[i * 3 + 1] = c[1] * l; C[i * 3 + 2] = c[2] * l;
    }
    pts.push(P); cols.push(C);
  }
  return { p: concat(pts), c: concat(cols) };
}

export function shaft() {
  const na = 100, ny = 74, P = new Float32Array(na * ny * 3), C = new Float32Array(na * ny * 3);
  const u = nz(na * ny);
  let k = 0;
  for (let i = 0; i < na; i++) {
    const a = 2 * Math.PI * i / na;
    for (let j = 0; j < ny; j++) {
      const y = TY0 + (TY1 - TY0) * j / (ny - 1);
      const R = (R0 + (R1 - R0) * Math.pow(y / TY1, 0.6)) * (1 + 0.03 * Math.sin(y * 0.05));
      P[k] = R * Math.cos(a); P[k + 1] = y; P[k + 2] = R * Math.sin(a);
      const tex = 0.45 + 0.55 * u[i * ny + j];
      const light = 0.55 + 0.45 * Math.pow(Math.max(0, Math.cos(a - 0.4)), 1.2);
      let c = STONE, l = light * (0.55 + 0.75 * tex);
      if (Math.abs(Math.sin(y * 0.42)) > 0.965) { c = STONE_D; l = 0.9 + 0.4 * u[(i * 31 + j * 7) % (na * ny)]; }
      C[k] = c[0] * l; C[k + 1] = c[1] * l; C[k + 2] = c[2] * l;
      k += 3;
    }
  }
  return { p: P, c: C };
}

export function lanternRoom() {
  const pts = [], cols = [];
  const nf = 8;
  for (let i = 0; i < nf; i++) {
    const a0 = 2 * Math.PI * i / nf, a1 = 2 * Math.PI * (i + 1) / nf;
    const na = 15, ny = 34, P = new Float32Array(na * ny * 3), C = new Float32Array(na * ny * 3);
    const u = nz(na * ny);
    let k = 0;
    for (let a = 0; a < na; a++) {
      const A = a0 + (a1 - a0) * a / (na - 1), rel = a / (na - 1);
      for (let j = 0; j < ny; j++) {
        const Y = LY0 + (LY1 - LY0) * j / (ny - 1), yy01 = j / (ny - 1);
        const R = 146;
        P[k] = R * Math.cos(A); P[k + 1] = Y; P[k + 2] = R * Math.sin(A);
        const front = (i === 1 || i === 2 || i === 3);
        const arch = front && Math.abs(rel - 0.5) < 0.40 && yy01 > 0.12 &&
          yy01 < 0.66 + 0.20 * Math.sqrt(Math.max(0, 1 - ((rel - 0.5) / 0.40) ** 2));
        const tex = 0.5 + 0.6 * u[k / 3 | 0];
        let c = STONE, l = (0.6 + 0.5 * tex) * (0.55 + 0.5 * Math.max(0, Math.cos(A - 0.5)));
        const edge = Math.abs(rel) < 0.05 || Math.abs(rel - 1) < 0.05;
        if (edge) { c = GILT; l = 0.85 + 0.3 * u[(a * 3 + j) % (na * ny)]; }
        if (arch) { c = [1.0, 0.70, 0.28]; l = 1.25 + 1.1 * u[(a * 5 + j * 3) % (na * ny)]; }
        C[k] = c[0] * l; C[k + 1] = c[1] * l; C[k + 2] = c[2] * l;
        k += 3;
      }
    }
    pts.push(P); cols.push(C);
  }
  for (const [yy, rr, gold] of [[LY0, 156, true], [LY1, 160, true], [LY0 + 6, 154, false]]) {
    for (let k = 0; k < 3; k++) {
      const n = 400, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = 2 * Math.PI * i / n, r = rr + k * 1.6;
        P[i * 3] = r * Math.cos(a); P[i * 3 + 1] = yy + k * 1.2; P[i * 3 + 2] = r * Math.sin(a);
        const l = 0.8 + 0.35 * RND();
        const c = gold ? GILT : FOIL;
        C[i * 3] = c[0] * l; C[i * 3 + 1] = c[1] * l; C[i * 3 + 2] = c[2] * l;
      }
      pts.push(P); cols.push(C);
    }
  }
  {
    const n = 40 * 10, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    let k = 0;
    for (let i = 0; i < 40; i++) {
      const a = 2 * Math.PI * i / 40;
      for (let j = 0; j < 10; j++) {
        const y = LY0 - 26 + 26 * j / 9;
        P[k] = 152 * Math.cos(a); P[k + 1] = y; P[k + 2] = 152 * Math.sin(a);
        const l = 0.7 + 0.3 * RND();
        C[k] = FOIL[0] * l; C[k + 1] = FOIL[1] * l; C[k + 2] = FOIL[2] * l;
        k += 3;
      }
    }
    pts.push(P); cols.push(C);
  }
  { const n = 900, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = RND() * 2 * Math.PI, rr = Math.sqrt(RND()) * 92;
      P[i * 3] = rr * Math.cos(a);
      P[i * 3 + 1] = LY0 + 8 + (LY1 - LY0 - 16) * RND();
      P[i * 3 + 2] = rr * Math.sin(a) * 0.8;
      const l = 0.55 + 0.75 * RND();
      C[i * 3] = 1.0 * l; C[i * 3 + 1] = 0.60 * l; C[i * 3 + 2] = 0.20 * l;
    }
    pts.push(P); cols.push(C); }
  return { p: concat(pts), c: concat(cols) };
}

export function roof() {
  const pts = [], cols = [];
  const nf = 8;
  for (let i = 0; i < nf; i++) {
    const a0 = 2 * Math.PI * i / nf + Math.PI / nf, a1 = a0 + 2 * Math.PI / nf;
    const nu = 24, nv = 15, P = new Float32Array(nu * nv * 3), C = new Float32Array(nu * nv * 3);
    const u = nz(nu * nv);
    let k = 0;
    for (let a = 0; a < nu; a++) {
      const U = a / (nu - 1);
      for (let b = 0; b < nv; b++) {
        const Vv = b / (nv - 1), A = a0 + (a1 - a0) * Vv;
        const R = 196 * Math.pow(1 - U, 0.92) + 2, Y = RY0 + (RY1 - RY0) * Math.pow(U, 1.05);
        P[k] = R * Math.cos(A); P[k + 1] = Y; P[k + 2] = R * Math.sin(A);
        const tex = 0.55 + 0.55 * u[a * nv + b];
        let c = CALF_L, l = 0.75 * tex * (0.65 + 0.35 * Math.max(0, Math.cos(A - 0.6))) + 0.25 * Math.max(0, Math.cos(A - 0.6));
        if (Vv < 0.10 || Vv > 0.90) { c = GILT; l = 1.0 + 0.35 * u[(a * 7 + b * 3) % (nu * nv)]; }
        else if (Math.abs(Math.sin(U * 34)) > 0.93) { c = FOIL; l = 0.5 + 0.4 * u[(a * 11 + b) % (nu * nv)]; }
        C[k] = c[0] * l; C[k + 1] = c[1] * l; C[k + 2] = c[2] * l;
        k += 3;
      }
    }
    pts.push(P); cols.push(C);
  }
  for (let k = 0; k < 3; k++) {
    const n = 520, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n, r = 202 + k * 2;
      P[i * 3] = r * Math.cos(a); P[i * 3 + 1] = RY0 - 3 - k * 2.5; P[i * 3 + 2] = r * Math.sin(a);
      const l = 0.9 + 0.3 * RND();
      C[i * 3] = GILT[0] * l; C[i * 3 + 1] = GILT[1] * l; C[i * 3 + 2] = GILT[2] * l;
    }
    pts.push(P); cols.push(C);
  }
  {
    const n = 70, P = new Float32Array(n * 4 * 3), C = new Float32Array(n * 4 * 3);
    let k = 0;
    for (let q = 0; q < 4; q++) {
      const a2 = 2 * Math.PI * q / 4;
      for (let j = 0; j < n; j++) {
        const y = RY1 - 4 + 50 * j / (n - 1);
        P[k] = 2.6 * Math.cos(a2); P[k + 1] = y; P[k + 2] = 2.6 * Math.sin(a2);
        const l = 1.0 + 0.3 * RND();
        C[k] = GILT[0] * l; C[k + 1] = GILT[1] * l; C[k + 2] = GILT[2] * l;
        k += 3;
      }
    }
    pts.push(P); cols.push(C);
  }
  return { p: concat(pts), c: concat(cols) };
}

export function vines(nspiral = 6) {
  const pts = [], cols = [];
  for (let s = 0; s < nspiral; s++) {
    const ph = RND() * 2 * Math.PI, ymax = (0.55 + 0.45 * RND()) * TY1;
    const n = 700, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    const turns = (5 + 4 * RND()) * 2 * Math.PI * (s % 2 ? 1 : -1);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), y = t * ymax;
      const a = ph + t * turns;
      const R = R0 + (R1 - R0) * Math.pow(y / TY1, 0.6) + 3;
      P[i * 3] = R * Math.cos(a); P[i * 3 + 1] = y; P[i * 3 + 2] = R * Math.sin(a);
      const l = 0.55 + 0.7 * RND();
      C[i * 3] = MOSS[0] * l; C[i * 3 + 1] = MOSS[1] * l; C[i * 3 + 2] = MOSS[2] * l;
    }
    pts.push(P); cols.push(C);
    for (const [cnt, col, spread] of [[220, MOSS_L, 3.2], [70, PINK, 2.6]]) {
      const Q = new Float32Array(cnt * 3), CC = new Float32Array(cnt * 3);
      for (let i = 0; i < cnt; i++) {
        const j = (RND() * n) | 0;
        Q[i * 3] = P[j * 3] + (RND() - 0.5) * spread * 3;
        Q[i * 3 + 1] = P[j * 3 + 1] + (RND() - 0.5) * spread * 3;
        Q[i * 3 + 2] = P[j * 3 + 2] + (RND() - 0.5) * spread * 3;
        const l = 0.7 + 0.6 * RND();
        CC[i * 3] = col[0] * l; CC[i * 3 + 1] = col[1] * l; CC[i * 3 + 2] = col[2] * l;
      }
      pts.push(Q); cols.push(CC);
    }
  }
  return { p: concat(pts), c: concat(cols) };
}

export function figure() {
  const pts = [], cols = [];
  const cy = 378, cz = 126;
  const add = (P, l0) => { const n = P.length / 3, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const l = l0 + 0.4 * RND(); C[i * 3] = DARK[0] * l; C[i * 3 + 1] = DARK[1] * l; C[i * 3 + 2] = DARK[2] * l; } pts.push(P); cols.push(C); };
  { const n = 900, P = new Float32Array(n * 3), r = 15;
    for (let i = 0; i < n; i++) {
      const th = Math.acos(1 - 2 * RND()), ph = RND() * 2 * Math.PI;
      P[i * 3] = r * Math.sin(th) * Math.cos(ph);
      P[i * 3 + 1] = cy + r * Math.cos(th);
      P[i * 3 + 2] = cz + r * Math.sin(th) * Math.sin(ph);
    }
    add(P, 1.0); }
  { const n = 1600, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const t = RND(), a = RND() * 2 * Math.PI, rr = 13 * (1 - 0.45 * t);
      P[i * 3] = rr * Math.cos(a); P[i * 3 + 1] = cy - 12 - 46 * t;
      P[i * 3 + 2] = cz + 2 + rr * Math.sin(a) * 0.8;
    }
    add(P, 1.0); }
  { const n = 1200, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const t = RND(), a = (RND() - 0.5) * Math.PI, rr = 6 + 22 * t;
      P[i * 3] = rr * Math.cos(a) * 1.1; P[i * 3 + 1] = cy - 58 - 6 * t;
      P[i * 3 + 2] = cz + 6 + 22 * t + rr * Math.sin(a) * 0.5;
    }
    add(P, 1.0); }
  { const n = 500, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const t = RND();
      P[i * 3] = -4 - 16 * t + (RND() - 0.5) * 5.2;
      P[i * 3 + 1] = cy - 20 - 16 * t + (RND() - 0.5) * 5.2;
      P[i * 3 + 2] = cz + 6 + 4 * Math.sin(t * 3) + (RND() - 0.5) * 5.2;
    }
    add(P, 1.0); }
  return { p: concat(pts), c: concat(cols) };
}

export function hair(nu = 96, nv = 38) {
  const P = new Float32Array(nu * nv * 3), C = new Float32Array(nu * nv * 3);
  let k = 0;
  for (let i = 0; i < nu; i++) {
    const U = i / (nu - 1);
    const y0 = 392 - 452 * Math.pow(U, 0.88);
    const z0 = 150 + 34 * Math.sin(U * 2.2) * U + 62 * U * U;
    const x0 = 12 * Math.sin(U * 4.6) * (0.2 + U) + 18 * U * U;
    const width = 30 + 150 * Math.pow(U, 1.15);
    for (let j = 0; j < nv; j++) {
      const V = -1 + 2 * j / (nv - 1);
      const x = x0 + V * width * (0.62 + 0.38 * Math.cos(U * 5.4));
      const z = z0 + V * width * 0.30 * Math.sin(U * 3.8 + 1);
      const y = y0 + V * 11 * Math.sin(U * 6.2);
      P[k] = x; P[k + 1] = y; P[k + 2] = z;
      const strand = 0.42 + 0.72 * Math.abs(Math.sin(V * 26 + U * 18));
      const light = (0.5 + 0.85 * Math.max(0, Math.cos(V * 1.1))) * strand;
      const l = 0.55 + 1.15 * light;
      C[k] = HAIR[0] * l; C[k + 1] = HAIR[1] * l; C[k + 2] = HAIR[2] * l;
      k += 3;
    }
  }
  return { p: P, c: C };
}

export function lanternList() {
  const L = [];
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const ang = side * (0.55 + 0.85 * RND());
    const rad = 230 + 170 * RND();
    L.push([Math.sin(ang) * rad, 150 + 380 * RND(), Math.cos(ang) * rad * 0.75, 0.8 + 0.5 * RND(), RND() * 2 * Math.PI]);
  }
  return L;
}

export function lanternPoints(cx, cy0, cz, sc, ph, tt) {
  const pts = [], cols = [];
  const s = 34 * sc;
  const cy = cy0 + 6 * Math.sin(tt * 0.9 + ph);
  const ang = 0.35 * Math.sin(tt * 0.5 + ph), ca = Math.cos(ang), sa = Math.sin(ang);
  const rot = (P, n) => {
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], z = P[i * 3 + 2];
      P[i * 3] = x * ca - z * sa + cx;
      P[i * 3 + 2] = x * sa + z * ca + cz;
    }
  };
  for (let q = 0; q < 4; q++) {
    const a0 = q * Math.PI / 2 + Math.PI / 4, cxx = Math.cos(a0), czz = Math.sin(a0);
    const nu = 9, nv = 10, P = new Float32Array(nu * nv * 3), C = new Float32Array(nu * nv * 3);
    let k = 0;
    for (let i = 0; i < nu; i++) {
      const u = -s * 0.8 + 1.6 * s * i / (nu - 1);
      for (let j = 0; j < nv; j++) {
        const w = -s + 2 * s * j / (nv - 1);
        P[k] = u * -czz + w * cxx; P[k + 1] = cy + w * 1.25; P[k + 2] = u * cxx + w * czz;
        const glow = 1.05 + 0.55 * RND();
        const c = j < nv / 3 ? AMBER_L : AMBER, l = j < nv / 3 ? glow * 1.45 : glow;
        C[k] = c[0] * l; C[k + 1] = c[1] * l; C[k + 2] = c[2] * l;
        k += 3;
      }
    }
    rot(P, nu * nv);
    pts.push(P); cols.push(C);
  }
  for (let q = 0; q < 4; q++) {
    const a0 = q * Math.PI / 2 + Math.PI / 4, cxx = Math.cos(a0), czz = Math.sin(a0);
    for (const hh of [-1.25, 1.25]) {
      const n = 12, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const u = -s * 0.8 + 1.6 * s * i / (n - 1);
        P[i * 3] = u * -czz + s * 0.85 * cxx; P[i * 3 + 1] = cy + hh * s; P[i * 3 + 2] = u * cxx + s * 0.85 * czz;
        const l = 0.9 + 0.3 * RND();
        C[i * 3] = GILT[0] * l; C[i * 3 + 1] = GILT[1] * l; C[i * 3 + 2] = GILT[2] * l;
      }
      rot(P, n);
      pts.push(P); cols.push(C);
    }
  }
  { const n = 110, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const rr = Math.sqrt(RND()) * 34 * sc, a = RND() * 2 * Math.PI;
      P[i * 3] = cx + rr * Math.cos(a) * 1.15;
      P[i * 3 + 1] = cy + rr * Math.sin(a) * 1.35;
      P[i * 3 + 2] = cz + rr * Math.cos(a + 1.4) * 0.35;
      const l = (1 - rr / (34 * sc + 1e-6)) * 3.0;
      C[i * 3] = 1.0 * l; C[i * 3 + 1] = 0.52 * l; C[i * 3 + 2] = 0.16 * l;
    }
    pts.push(P); cols.push(C); }
  { const n = 60, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      P[i * 3] = cx + (RND() - 0.5) * 4.4 * sc * 2;
      P[i * 3 + 1] = cy + (RND() - 0.5) * 6.8 * sc * 2;
      P[i * 3 + 2] = cz + (RND() - 0.5) * 4.4 * sc * 2;
      const l = 2.6 + 0.6 * RND();
      C[i * 3] = AMBER_L[0] * l; C[i * 3 + 1] = AMBER_L[1] * l; C[i * 3 + 2] = AMBER_L[2] * l;
    }
    pts.push(P); cols.push(C); }
  return { p: concat(pts), c: concat(cols) };
}
