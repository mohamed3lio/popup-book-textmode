import * as ENGINE from './engine.js';
const { W, H, PANEL_Y, SCENE_H, composite, fillBgGlow } = ENGINE;
const S = ENGINE.S || 1;
import { renderScene, DUR } from './timeline.js';
import { renderSceneRay, inkPass, inkCount } from './ray.js';
import { drawPanel } from './panel.js';

const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
const scene = ctx.createImageData(W, SCENE_H);
const panel = ctx.createImageData(W, H - PANEL_Y);
const p32 = new Uint32Array(panel.data.buffer);
for (let i = 0; i < p32.length; i++) p32[i] = 0xff070302;   // opaque #020307

// Full-resolution panel layer: the scene can render below 1:1 while the code
// panel keeps its native 1080x564 resolution, so the code stays sharp.
const PW = 1080, PH_ = 564;
const pcan = document.createElement('canvas');
pcan.id = 'p';
pcan.width = PW; pcan.height = PH_;
pcan.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;image-rendering:pixelated;display:block';
document.body.appendChild(pcan);
const pctx = pcan.getContext('2d');
const OVERLAY = S < 0.999;
function layoutPanel() {
  if (!OVERLAY) { pcan.style.display = 'none'; return; }
  const r = canvas.getBoundingClientRect();
  const sc = r.width / W;
  pcan.style.left = r.left + 'px';
  pcan.style.top = (r.top + PANEL_Y * sc) + 'px';
  pcan.style.width = (W * sc) + 'px';
  pcan.style.height = ((H - PANEL_Y) * sc) + 'px';
}
window.addEventListener('resize', layoutPanel);
window.addEventListener('orientationchange', layoutPanel);
setTimeout(layoutPanel, 0);

const params = new URLSearchParams(location.search);
const RAY = params.get('ray') !== '0';
const INK = RAY && params.get('ink') !== '0';
let TF = 0, TI = 0;
const paint = (img) => {
  if (!INK) { composite(img, scene.data); return; }
  let a = performance.now();
  fillBgGlow(scene.data);
  let b = performance.now(); TF += b - a;
  inkPass(scene.data);
  TI += performance.now() - b;
};
const render = (t, frame) => (RAY ? renderSceneRay(t, frame) : renderScene(t, frame));
const fixed = params.has('t') ? parseFloat(params.get('t')) : null;

function drawAt(t) {
  const frame = Math.round(t * 30);
  const T = (typeof window !== 'undefined') ? (window.__ft || (window.__ft = {})) : {};
  let a = performance.now();
  const img = render(t, frame);
  let b = performance.now(); T.render = +(b - a).toFixed(2);
  paint(img);
  let c = performance.now(); T.comp = +(c - b).toFixed(2);
  ctx.putImageData(scene, 0, 0);
  ctx.putImageData(panel, 0, PANEL_Y);
  let d = performance.now(); T.put = +(d - c).toFixed(2);
  if (OVERLAY) {
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    drawPanel(pctx, t, { W: PW, PANEL_Y: 0, PANEL_H: PH_, S: 1 });
  } else {
    drawPanel(ctx, t);
  }
  T.panel = +(performance.now() - d).toFixed(2);
  if (t < 0.66) {
    const a = (1 - (t < 0.30 ? 0 : Math.min(1, Math.max(0, (t - 0.30) / 0.36)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (t - 0.30) / 0.36))))) * Math.min(1, t / 0.05);
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.font = (92 * S) + 'px "DejaVu Sans Mono", monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(200,200,255,0.95)'; ctx.shadowBlur = 42;
    ctx.fillStyle = '#f4f2fa';
    ctx.fillText('f', W / 2, SCENE_H * 0.487);
    ctx.fillText('f', W / 2, SCENE_H * 0.487);
    ctx.restore();
  }
}

// Device check: watch the first frames at the current scale and, if the device
// cannot hold 55 fps, drop one notch and reload. A device that keeps up never
// reloads, so the default stays full resolution.
const NOTCHES = [1, 0.75, 0.6, 0.5, 0.4, 0.34];
const ADAPT = !params.has('t') && !params.has('bench');
let adaptN = 0, adaptT0 = 0;

const bench = params.has('bench') ? parseInt(params.get('bench'), 10) : 0;
if (bench > 0) {
  drawAt(11.5);
  const T = { render: 0, comp: 0, put: 0, panel: 0 };
  for (let i = 0; i < bench; i++) {
    const t = 11.5 + i * 0.03;
    let a = performance.now();
    const img = render(t, Math.round(t * 30));
    let b = performance.now(); T.render += b - a;
    paint(img);
    let c = performance.now(); T.comp += c - b;
    ctx.putImageData(scene, 0, 0); ctx.putImageData(panel, 0, PANEL_Y);
    let d = performance.now(); T.put += d - c;
    if (OVERLAY) { pctx.setTransform(1, 0, 0, 1, 0, 0); drawPanel(pctx, t, { W: PW, PANEL_Y: 0, PANEL_H: PH_, S: 1 }); }
    else drawPanel(ctx, t);
    T.panel += performance.now() - d;
  }
  ctx.save();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 900, 200);
  ctx.fillStyle = '#0f0'; ctx.font = '40px monospace'; ctx.textAlign = 'left';
  const f = (v) => (v / bench).toFixed(1);
  ctx.fillText('render ' + f(T.render) + '  comp ' + f(T.comp), 20, 60);
  ctx.fillText('put ' + f(T.put) + '  panel ' + f(T.panel), 20, 120);
  ctx.fillText('fill ' + (TF / bench).toFixed(1) + '  inkdraw ' + (TI / bench).toFixed(1) + '  n ' + inkCount(), 20, 180);
  ctx.restore();
  document.title = 'ready';
} else if (fixed !== null) {
  drawAt(fixed);
  document.title = 'ready';
} else {
  // requestAnimationFrame with a real time delta: the timeline is in seconds, so
  // the duration never changes with the frame rate.
  let at = 0, last = performance.now();
  let paused = false;
  let fpsFrames = 0, fpsT0 = performance.now(), fpsShown = 0;
  const showFps = params.has('fps');
  const loop = () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused) { at = (at + dt) % DUR; }
    drawAt(at);
    fpsFrames++;
    if (now - fpsT0 >= 500) { fpsShown = Math.round((fpsFrames * 1000) / (now - fpsT0)); fpsFrames = 0; fpsT0 = now; }
    if (ADAPT) {
      if (adaptN === 5) adaptT0 = now;
      adaptN++;
      if (adaptN === 35) {
        const fps = 30000 / Math.max(1, now - adaptT0);
        if (fps < 55) {
          const next = NOTCHES.find((v) => v < S - 1e-6);
          if (next) {
            const u = new URL(location.href);
            u.searchParams.set('s', String(next));
            location.replace(u.toString());
          }
        }
      }
    }
    if (showFps) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, 210, 54);
      ctx.fillStyle = '#6f6'; ctx.font = '34px monospace'; ctx.textAlign = 'left';
      ctx.fillText(fpsShown + ' fps', 12, 38);
      ctx.restore();
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { paused = !paused; last = performance.now(); }
    if (e.key === 'r' || e.key === 'R') { at = 0; }
  });
}
