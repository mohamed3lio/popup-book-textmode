// Character-grid ("textmode") renderer: glyph atlas, camera, rasteriser, bloom, background.
// Internal render scale: the scene is drawn into a smaller canvas and the browser
// upscales it (image-rendering: pixelated), which cuts the per-cell march by 1/S^2.
export const S = (() => {
  try {
    const v = parseFloat(new URLSearchParams(location.search).get('s'));
    return Math.min(1, Math.max(0.28, v > 0 ? v : 1));
  } catch (e) { return 0.5; }
})();
export const W = Math.round(1080 * S), H = Math.round(1920 * S), PANEL_Y = Math.round(1356 * S), SCENE_H = PANEL_Y;
const CHARS = (() => { let s = ''; for (let c = 33; c < 127; c++) s += String.fromCharCode(c); return s; })();
const NC = CHARS.length;
const FONT = '"DejaVu Sans Mono", "Menlo", "Consolas", monospace';

function makeGrid(cw, ch, size, bold) {
  const cols = Math.floor(W / cw), rows = Math.floor(SCENE_H / ch);
  const cv = document.createElement('canvas');
  cv.width = cw + 6; cv.height = ch + 8;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const offs = [], wts = [];
  for (let i = 0; i < NC; i++) {
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#fff';
    ctx.font = (bold ? 'bold ' : '') + size + 'px ' + FONT;
    ctx.textBaseline = 'top';
    ctx.fillText(CHARS[i], 1, 0);
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const o = [], w = [];
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const a = d[((y + 2) * cv.width + (x + 1)) * 4 + 3] / 255;
      if (a > 0.06) { o.push(y * W + x); w.push(a); }
    }
    offs.push(Int32Array.from(o)); wts.push(Float32Array.from(w));
  }
  return { cw, ch, cols, rows, offs, wts };
}

export const GRID_FINE = makeGrid(6, 9, Math.max(5, 11 * S), false);
export const GRID_BIG = makeGrid(13, 19, Math.max(9, 28 * S), false);

function hash(a, b, c) {
  let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) & 0x7fffffff;
}

export class Cam {
  constructor(eye, target, fov = 34) {
    this.eye = eye.slice();
    let fx = target[0] - eye[0], fy = target[1] - eye[1], fz = target[2] - eye[2];
    const n = Math.hypot(fx, fy, fz) || 1; fx /= n; fy /= n; fz /= n;
    this.fwd = [fx, fy, fz];
    const rx = -fz, ry = 0, rz = fx;                 // fwd x up, up = (0,1,0)
    const rn = Math.hypot(rx, ry, rz) || 1;
    this.right = [rx / rn, ry / rn, rz / rn];
    this.upv = [
      this.right[1] * fz - this.right[2] * fy,
      this.right[2] * fx - this.right[0] * fz,
      this.right[0] * fy - this.right[1] * fx,
    ];
    this.f = (SCENE_H * 0.5) / Math.tan((fov * Math.PI / 180) * 0.5);
    this.cx = W * 0.5; this.cy = SCENE_H * 0.5;
  }
}

const SZ = SCENE_H * W * 3;
const QW = Math.floor(W / 4), QH = Math.floor(SCENE_H / 4);
const B_RAST = new Float32Array(SZ), B_BRIGHT = new Float32Array(SZ);
const CC = new Float32Array(30000 * 3), AL = new Float32Array(30000);
const BG4 = new Float32Array(QW * QH * 3), GLOW4 = new Float32Array(QW * QH * 3);
export { QW, QH, BG4, GLOW4 };

export function rasterize(pts, cols, alphas, cam, frame, grid = GRID_FINE, gain = 1) {
  const out = B_RAST;
  out.fill(0);
  const n = alphas.length;
  if (!n) return out;
  const ncell = grid.cols * grid.rows;
  const zbest = new Float32Array(ncell).fill(1e30);
  const ibest = new Int32Array(ncell).fill(-1);
  const cw = grid.cw, ch = grid.ch;
  const { right, upv, fwd, eye, f, cx: ccx, cy: ccy } = cam;
  for (let i = 0; i < n; i++) {
    const i3 = i * 3;
    const dx = pts[i3] - eye[0], dy = pts[i3 + 1] - eye[1], dz = pts[i3 + 2] - eye[2];
    const z = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
    if (z < 20) continue;
    const sx = ccx + f * (dx * right[0] + dy * right[1] + dz * right[2]) / z;
    const sy = ccy - f * (dx * upv[0] + dy * upv[1] + dz * upv[2]) / z;
    if (sx < 0 || sx >= W || sy < 0 || sy >= SCENE_H) continue;
    const gx = Math.min(grid.cols - 1, Math.max(0, (sx / cw) | 0));
    const gy = Math.min(grid.rows - 1, Math.max(0, (sy / ch) | 0));
    const cell = gy * grid.cols + gx;
    if (z < zbest[cell]) { zbest[cell] = z; ibest[cell] = i; }
  }
  const half = frame >> 1;
  // per-cell colour, then two dilation passes so surfaces read as a continuous field of
  // glyphs instead of isolated bright dots on black (matches the reel's look).
  const cc = CC, al = AL;
  for (let cell = 0; cell < ncell; cell++) {
    const i = ibest[cell];
    if (i < 0) { al[cell] = 0; continue; }
    const i3 = i * 3;
    cc[cell * 3] = cols[i3]; cc[cell * 3 + 1] = cols[i3 + 1]; cc[cell * 3 + 2] = cols[i3 + 2];
    al[cell] = alphas[i];
  }
  const G = grid.cols, R = grid.rows;
  for (let pass = 0; pass < 2; pass++) {
    for (let gy = 1; gy < R - 1; gy++) {
      for (let gx = 1; gx < G - 1; gx++) {
        const cell = gy * G + gx;
        if (al[cell] > 0) continue;
        let r = 0, g2 = 0, b2 = 0, a = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nb = cell + dy * G + dx;
            if (al[nb] <= 0) continue;
            r += cc[nb * 3]; g2 += cc[nb * 3 + 1]; b2 += cc[nb * 3 + 2]; a += al[nb]; cnt++;
          }
        }
        if (!cnt) continue;
        cc[cell * 3] = r / cnt; cc[cell * 3 + 1] = g2 / cnt; cc[cell * 3 + 2] = b2 / cnt;
        al[cell] = (a / cnt) * 0.55;
      }
    }
  }
  for (let cell = 0; cell < ncell; cell++) {
    const m = al[cell] * gain;
    if (m <= 0) continue;
    const gx = cell % G, gy = (cell / G) | 0;
    const g = hash(gx, gy, half) % NC;
    const off = grid.offs[g], wt = grid.wts[g];
    const base = (gy * ch) * W + gx * cw;
    const cr = cc[cell * 3] * m, cg = cc[cell * 3 + 1] * m, cb = cc[cell * 3 + 2] * m;
    for (let k = 0; k < off.length; k++) {
      const p = (base + off[k]) * 3, w = wt[k];
      out[p] += w * cr; out[p + 1] += w * cg; out[p + 2] += w * cb;
    }
  }
  return out;
}

function down(src, f) {
  const h = Math.floor(SCENE_H / f) * f, w = Math.floor(W / f) * f;
  const oh = h / f, ow = w / f;
  const out = new Float32Array(oh * ow * 3);
  for (let y = 0; y < h; y += f) {
    for (let x = 0; x < w; x += f) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < f; j++) {
        let p = ((y + j) * W + x) * 3;
        for (let i = 0; i < f; i++, p += 3) { r += src[p]; g += src[p + 1]; b += src[p + 2]; }
      }
      const q = ((y / f) * ow + x / f) * 3, inv = 1 / (f * f);
      out[q] = r * inv; out[q + 1] = g * inv; out[q + 2] = b * inv;
    }
  }
  return { img: out, ow, oh };
}

let _blurTmp = null;
function boxblurInto(img, ow, oh, r, out) {
  const n = ow * oh * 3;
  if (!_blurTmp || _blurTmp.length !== n) _blurTmp = new Float32Array(n);
  const tmp = _blurTmp;
  const inv = 1 / (2 * r + 1), W3 = ow * 3;
  for (let y = 0; y < oh; y++) {
    const o = y * W3;
    let s0 = 0, s1 = 0, s2 = 0;
    for (let i = -r; i <= r; i++) {
      const x = Math.min(ow - 1, Math.max(0, i)) * 3 + o;
      s0 += img[x]; s1 += img[x + 1]; s2 += img[x + 2];
    }
    for (let x = 0; x < ow; x++) {
      const q = o + x * 3;
      tmp[q] = s0 * inv; tmp[q + 1] = s1 * inv; tmp[q + 2] = s2 * inv;
      const a = Math.min(ow - 1, Math.max(0, x + r + 1)) * 3 + o;
      const b = Math.max(0, x - r) * 3 + o;
      s0 += img[a] - img[b]; s1 += img[a + 1] - img[b + 1]; s2 += img[a + 2] - img[b + 2];
    }
  }
  if (!boxblurInto._acc || boxblurInto._acc.length !== W3) boxblurInto._acc = new Float32Array(W3);
  const acc = boxblurInto._acc;
  acc.fill(0);
  for (let i = -r; i <= r; i++) {
    const y = Math.min(oh - 1, Math.max(0, i)) * W3;
    for (let k = 0; k < W3; k++) acc[k] += tmp[y + k];
  }
  for (let y = 0; y < oh; y++) {
    const o = y * W3;
    for (let k = 0; k < W3; k++) out[o + k] = acc[k] * inv;
    const ya = Math.min(oh - 1, y + r + 1) * W3, yb = Math.max(0, y - r) * W3;
    for (let k = 0; k < W3; k++) acc[k] += tmp[ya + k] - tmp[yb + k];
  }
  return out;
}

let B_Q = null;
export function bloom(img, thr = 0.90, strength = [0.26, 0.18, 0.11]) {
  // bright pass at 1/8 resolution: the glow is soft, so 8x8 blocks are plenty
  const qw = QW, qh = QH;
  const bw = Math.max(2, qw >> 1), bh = Math.max(2, qh >> 1);
  if (!bloom._b || bloom._b.length !== bw * bh * 3) bloom._b = new Float32Array(bw * bh * 3);
  const bright = bloom._b;
  for (let j = 0; j < bh; j++) {
    const row = (j * 8) * W * 3;
    for (let i = 0; i < bw; i++) {
      const p0 = row + i * 24;
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < 4; k++) {
        const p = p0 + (k & 1) * 12 + (k >> 1) * W * 6;
        if (img[p] > r) r = img[p];
        if (img[p + 1] > g) g = img[p + 1];
        if (img[p + 2] > b) b = img[p + 2];
      }
      const m = r > g ? (r > b ? r : b) : (g > b ? g : b);
      let k2 = (m - thr) / (1 - thr);
      k2 = k2 < 0 ? 0 : k2 > 1 ? 1 : k2;
      const q = (j * bw + i) * 3;
      bright[q] = r * k2; bright[q + 1] = g * k2; bright[q + 2] = b * k2;
    }
  }
  if (!bloom._b1a) { bloom._b1a = new Float32Array(bw * bh * 3); bloom._b1b = new Float32Array(bw * bh * 3); }
  const b1 = boxblurInto(boxblurInto(bright, bw, bh, 4, bloom._b1a), bw, bh, 4, bloom._b1b);
  const ow = Math.max(2, bw >> 1), oh = Math.max(2, bh >> 1);
  if (!bloom._d8 || bloom._d8.length !== ow * oh * 3) bloom._d8 = new Float32Array(ow * oh * 3);
  const d8 = bloom._d8;
  for (let j = 0; j < oh; j++) {
    for (let i = 0; i < ow; i++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const p = ((j * 2 + dy) * bw + (i * 2 + dx)) * 3;
        r += b1[p]; g += b1[p + 1]; b += b1[p + 2];
      }
      const q = (j * ow + i) * 3;
      d8[q] = r * 0.25; d8[q + 1] = g * 0.25; d8[q + 2] = b * 0.25;
    }
  }
  if (!bloom._b2a) { bloom._b2a = new Float32Array(ow * oh * 3); bloom._b2b = new Float32Array(ow * oh * 3); }
  const b2 = boxblurInto(boxblurInto(d8, ow, oh, 3, bloom._b2a), ow, oh, 3, bloom._b2b);
  const gl = GLOW4;
  for (let j = 0; j < qh; j++) {
    const sj = Math.min(bh - 1, j >> 1), sj2 = Math.min(oh - 1, j >> 2);
    for (let i = 0; i < qw; i++) {
      const q = (j * qw + i) * 3;
      const q1 = (sj * bw + Math.min(bw - 1, i >> 1)) * 3;
      const q2 = (sj2 * ow + Math.min(ow - 1, i >> 2)) * 3;
      gl[q] = b1[q1] * strength[0] + b2[q2] * strength[1];
      gl[q + 1] = b1[q1 + 1] * strength[0] + b2[q2 + 1] * strength[1];
      gl[q + 2] = b1[q1 + 2] * strength[0] + b2[q2 + 2] * strength[1];
    }
  }
  return gl;
}

export function background4(t, opt) {
  const { cx = 0.5, cy = 0.42, glow = 1, warm = 0, purple = 1, spread = 1 } = opt || {};
  const gx = cx * W, gy = cy * SCENE_H;
  const ax = 620 * spread, ay = 700 * spread;
  const out = BG4;
  const qw = QW, qh = QH;
  const colX = new Float32Array(qw), halX = new Float32Array(qw), vigX = new Float32Array(qw);
  for (let i = 0; i < qw; i++) {
    const x = i * 4;
    const d = (x - gx) / ax; colX[i] = Math.exp(-d * d * 1.8); halX[i] = Math.exp(-d * d * 0.28);
    const v = (x - W * 0.5) / (W * 0.66); vigX[i] = v * v;
  }
  const pur = [0.34 * purple, 0.14 * purple, 0.52 * purple];
  const wm = [0.60 * warm, 0.28 * warm, 0.07 * warm];
  for (let j = 0; j < qh; j++) {
    const y = j * 4;
    const d = (y - gy) / ay;
    const core = Math.exp(-d * d * 1.8), halo = Math.exp(-d * d * 0.28);
    const vy = (y - SCENE_H * 0.44) / (SCENE_H * 0.70); const vy2 = vy * vy;
    const row = j * qw * 3;
    for (let x = 0; x < qw; x++) {
      const c = colX[x] * core, h = halX[x] * halo;
      let vig = 1 - 1.15 * (vigX[x] + vy2);
      vig = vig < 0 ? 0 : vig > 1 ? 1 : vig;
      const p = row + x * 3;
      out[p] = (0.003 + h * pur[0] * 0.075 * glow + c * (pur[0] * 0.26 + wm[0] * 0.08) * glow) * vig;
      out[p + 1] = (0.004 + h * pur[1] * 0.075 * glow + c * (pur[1] * 0.26 + wm[1] * 0.08) * glow) * vig;
      out[p + 2] = (0.007 + h * pur[2] * 0.075 * glow + c * (pur[2] * 0.26 + wm[2] * 0.08) * glow) * vig;
    }
  }
  return out;
}


// Background + glow only, written with row templates: the two fields are constant
// inside each 4x4 block, so a block costs one packed colour and four memcpy rows
// instead of sixteen pixels of float maths. Glyph ink is drawn afterwards on top.
export function fillBgGlow(data) {
  const u32 = new Uint32Array(data.buffer);
  const BW = W >> 2, BH = SCENE_H >> 2;
  const tmpl = fillBgGlow._t && fillBgGlow._t.length === W ? fillBgGlow._t : (fillBgGlow._t = new Uint32Array(W));
  for (let by = 0; by < BH; by++) {
    const qrow = by * QW * 3;
    for (let bx = 0; bx < BW; bx++) {
      const q = qrow + bx * 3;
      let r = BG4[q] * 255 + GLOW4[q] * 255;
      let g = BG4[q + 1] * 255 + GLOW4[q + 1] * 255;
      let b = BG4[q + 2] * 255 + GLOW4[q + 2] * 255;
      r = r > 255 ? 255 : r; g = g > 255 ? 255 : g; b = b > 255 ? 255 : b;
      const c = 0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
      const o = bx * 4;
      tmpl[o] = c; tmpl[o + 1] = c; tmpl[o + 2] = c; tmpl[o + 3] = c;
    }
    for (let k = BW * 4; k < W; k++) tmpl[k] = tmpl[BW * 4 - 1];
    const base = by * 4 * W;
    u32.set(tmpl, base); u32.set(tmpl, base + W);
    u32.set(tmpl, base + 2 * W); u32.set(tmpl, base + 3 * W);
  }
  // rows left over when SCENE_H is not a multiple of 4 (happens at s<1)
  for (let y = BH * 4; y < SCENE_H; y++) {
    const qrow = Math.min(QH - 1, y >> 2) * QW * 3;
    for (let x = 0; x < W; x++) {
      const q = qrow + (x >> 2) * 3;
      let r = BG4[q] * 255 + GLOW4[q] * 255;
      let g = BG4[q + 1] * 255 + GLOW4[q + 1] * 255;
      let b = BG4[q + 2] * 255 + GLOW4[q + 2] * 255;
      r = r > 255 ? 255 : r; g = g > 255 ? 255 : g; b = b > 255 ? 255 : b;
      u32[y * W + x] = 0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
    }
  }
}

export function composite(img, data) {
  const u32 = new Uint32Array(data.buffer);
  const f32 = new Uint32Array(img.buffer, img.byteOffset, img.length);
  const qw = QW, W3 = W * 3;
  for (let y = 0; y < SCENE_H; y += 4) {
    const qrow = Math.min(QH - 1, (y >> 2)) * qw * 3;
    const ymax = Math.min(4, SCENE_H - y);
    for (let x = 0; x < W; x += 4) {
      const q = qrow + (x >> 2) * 3;
      const br = BG4[q] * 255, bg = BG4[q + 1] * 255, bb = BG4[q + 2] * 255;
      const gr = GLOW4[q] * 255, gg = GLOW4[q + 1] * 255, gb = GLOW4[q + 2] * 255;
      const xmax = Math.min(4, W - x);
      // Empty blocks are the common case: the scene is sparse glyph ink. A block is
      // empty when every float word in it is bit-zero, so one OR pass skips the
      // whole colour path and just stamps the (constant) background+glow colour.
      if (xmax === 4 && ymax === 4) {
        const r0 = (y * W + x) * 3;
        const z = (f32[r0] | f32[r0 + 1] | f32[r0 + 2] | f32[r0 + 3] | f32[r0 + 4] | f32[r0 + 5]
          | f32[r0 + 6] | f32[r0 + 7] | f32[r0 + 8] | f32[r0 + 9] | f32[r0 + 10] | f32[r0 + 11]
          | f32[r0 + W3] | f32[r0 + W3 + 1] | f32[r0 + W3 + 2] | f32[r0 + W3 + 3] | f32[r0 + W3 + 4]
          | f32[r0 + W3 + 5] | f32[r0 + W3 + 6] | f32[r0 + W3 + 7] | f32[r0 + W3 + 8]
          | f32[r0 + W3 + 9] | f32[r0 + W3 + 10] | f32[r0 + W3 + 11]
          | f32[r0 + W3 * 2] | f32[r0 + W3 * 2 + 1] | f32[r0 + W3 * 2 + 2] | f32[r0 + W3 * 2 + 3]
          | f32[r0 + W3 * 2 + 4] | f32[r0 + W3 * 2 + 5] | f32[r0 + W3 * 2 + 6] | f32[r0 + W3 * 2 + 7]
          | f32[r0 + W3 * 2 + 8] | f32[r0 + W3 * 2 + 9] | f32[r0 + W3 * 2 + 10] | f32[r0 + W3 * 2 + 11]
          | f32[r0 + W3 * 3] | f32[r0 + W3 * 3 + 1] | f32[r0 + W3 * 3 + 2] | f32[r0 + W3 * 3 + 3]
          | f32[r0 + W3 * 3 + 4] | f32[r0 + W3 * 3 + 5] | f32[r0 + W3 * 3 + 6] | f32[r0 + W3 * 3 + 7]
          | f32[r0 + W3 * 3 + 8] | f32[r0 + W3 * 3 + 9] | f32[r0 + W3 * 3 + 10] | f32[r0 + W3 * 3 + 11]) >>> 0;
        if (z === 0) {
          let r = br + gr, g2 = bg + gg, b = bb + gb;
          r = r > 255 ? 255 : r; g2 = g2 > 255 ? 255 : g2; b = b > 255 ? 255 : b;
          const c = 0xff000000 | ((b | 0) << 16) | ((g2 | 0) << 8) | (r | 0);
          const row = y * W + x;
          u32[row] = c; u32[row + 1] = c; u32[row + 2] = c; u32[row + 3] = c;
          u32[row + W] = c; u32[row + W + 1] = c; u32[row + W + 2] = c; u32[row + W + 3] = c;
          u32[row + W * 2] = c; u32[row + W * 2 + 1] = c; u32[row + W * 2 + 2] = c; u32[row + W * 2 + 3] = c;
          u32[row + W3] = c; u32[row + W3 + 1] = c; u32[row + W3 + 2] = c; u32[row + W3 + 3] = c;
          continue;
        }
      }
      for (let j = 0; j < ymax; j++) {
        const row = (y + j) * W + x;
        let p = row * 3;
        for (let i = 0; i < xmax; i++, p += 3) {
          let r = img[p] * 255 + br + gr;
          let g2 = img[p + 1] * 255 + bg + gg;
          let b = img[p + 2] * 255 + bb + gb;
          r = r > 255 ? 255 : r; g2 = g2 > 255 ? 255 : g2; b = b > 255 ? 255 : b;
          u32[row + i] = 0xff000000 | ((b | 0) << 16) | ((g2 | 0) << 8) | (r | 0);
        }
      }
    }
  }
}
