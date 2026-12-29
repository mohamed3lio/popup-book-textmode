// Bottom code panel: the listing that draws the scene, with a moving cursor line.
import { W, H, PANEL_Y , S } from './engine.js';
import { SRC } from './listing.js';

const LINES = SRC.split('\n');
if (LINES.length && LINES[0].trim() === '') LINES.shift();

const FUNCS = {};
LINES.forEach((ln, i) => {
  const s = ln.trim();
  for (const key of ['void ', 'struct ', 'template']) {
    if (s.startsWith(key) && s.includes('(')) {
      const name = s.slice(key.length).split('(')[0].trim();
      if (name && !(name in FUNCS)) FUNCS[name] = i;
      break;
    }
  }
});
const PHASES = [[0.00, 'expose'], [1.25, 'sundial'], [2.60, 'sundial'], [3.80, 'binding'],
[4.95, 'pages'], [6.30, 'bluff'], [7.70, 'keep'], [8.80, 'chamber'], [9.60, 'hair'],
[11.40, 'lantern'], [13.00, 'render']];

function funcLen(name) {
  const start = FUNCS[name];
  let depth = 0;
  for (let i = start; i < LINES.length; i++) {
    depth += (LINES[i].match(/{/g) || []).length - (LINES[i].match(/}/g) || []).length;
    if (i > start && depth <= 0) return Math.max(4, i - start - 1);
  }
  return 20;
}

export function panelState(t) {
  let cur = PHASES[0][1], t0 = 0, nxt = 15;
  PHASES.forEach(([ts, name], i) => {
    if (t >= ts) { cur = name; t0 = ts; nxt = i + 1 < PHASES.length ? PHASES[i + 1][0] : 15.0; }
  });
  const start = FUNCS[cur] || 0, n = funcLen(cur);
  const prog = Math.min(1, Math.max(0, (t - t0) / Math.max(0.6, nxt - t0)));
  return { idx: start + Math.floor(prog * (n - 1)), func: cur + '()' };
}

const KW = new Set(['float', 'bool', 'int', 'void', 'for', 'if', 'else', 'return', 'const', 'auto',
  'struct', 'template', 'while', 'continue', 'static', 'V', 'true', 'false']);
const C_KW = [219, 140, 84], C_NUM = [214, 161, 97], C_ID = [201, 209, 222];
const C_CMT = [102, 120, 102], C_PUNC = [158, 168, 189];

export function colorize(line) {
  const out = [];
  if (line.trim().startsWith('//')) return [[line, C_CMT]];
  let i = 0;
  while (i < line.length) {
    const c = line[i];
    if (line.slice(i, i + 2) === '//') { out.push([line.slice(i), C_CMT]); break; }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j++;
      const w = line.slice(i, j);
      out.push([w, KW.has(w) ? C_KW : C_ID]); i = j; continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(line[i + 1] || ''))) {
      let j = i;
      while (j < line.length && /[0-9.fFeE]/.test(line[j])) j++;
      out.push([line.slice(i, j), C_NUM]); i = j; continue;
    }
    out.push([c, C_PUNC]); i++;
  }
  return out;
}

export const PANEL_H = H - PANEL_Y;
const FIRST = 62, LH = 23.4, CODE_X = 148, GUT_R = 106, ADV = 10.0, NVIS = 23;

export function drawPanel(ctx, t, O) {
  const W_ = O ? O.W : W, PY_ = O ? O.PANEL_Y : PANEL_Y, PH_ = O ? O.PANEL_H : PANEL_H, S_ = O ? O.S : S;
  const { idx: cur, func } = panelState(t);
  ctx.save();
  ctx.translate(0, PY_);
  ctx.fillStyle = '#020307';
  ctx.fillRect(0, 0, W_, PH_);
  ctx.font = (19 * S_) + 'px "DejaVu Sans Mono", monospace';
  ctx.fillStyle = 'rgb(152,160,174)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(func, W_ - 320, 29);
  ctx.fillText('Ln ' + (cur + 1), W_ - 110, 29);
  ctx.strokeStyle = 'rgb(48,54,68)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(58, 48.5); ctx.lineTo(W_ - 48, 48.5); ctx.stroke();
  const first = Math.max(0, cur - 9);
  const hl = FIRST + (cur - first) * LH;
  ctx.fillStyle = 'rgb(17,44,76)';
  ctx.fillRect(0, hl - 4, W_, LH - 2);
  ctx.fillStyle = 'rgb(38,96,156)';
  ctx.fillRect(0, hl - 4, 3, LH - 2);
  ctx.font = (16.6 * S_) + 'px "DejaVu Sans Mono", monospace';
  for (let n = first; n < Math.min(LINES.length, first + NVIS + 3); n++) {
    const y = FIRST + (n - first) * LH;
    if (y < 52) continue;
    const num = String(n + 1);
    ctx.fillStyle = n === cur ? 'rgb(168,180,198)' : 'rgb(78,88,104)';
    ctx.textAlign = 'right';
    ctx.fillText(num, GUT_R - 4, y + 15);
    ctx.textAlign = 'left';
    let x = CODE_X;
    for (const [txt, rgb] of colorize(LINES[n])) {
      const m = n === cur ? 1.22 : 0.9, add = n === cur ? 12 : 0;
      ctx.fillStyle = `rgb(${Math.min(255, rgb[0] * m + add) | 0},${Math.min(255, rgb[1] * m + add) | 0},${Math.min(255, rgb[2] * m + add) | 0})`;
      ctx.fillText(txt, x, y + 15);
      x += txt.length * ADV;
    }
    if (n === cur) { ctx.fillStyle = 'rgb(214,224,238)'; ctx.fillRect(x + 2, y, 2, 17); }
  }
  ctx.restore();
}
