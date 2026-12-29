import * as ENGINE from './engine.js?v=5';
const { W, H, PANEL_Y, SCENE_H, composite } = ENGINE;
const S = ENGINE.S || 1;
import { renderScene, DUR } from './timeline.js?v=5';
import { renderSceneRay } from './ray.js?v=5';
import { drawPanel } from './panel.js?v=5';

const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
const scene = ctx.createImageData(W, SCENE_H);
const panel = ctx.createImageData(W, H - PANEL_Y);
const p32 = new Uint32Array(panel.data.buffer);
for (let i = 0; i < p32.length; i++) p32[i] = 0xff070302;   // opaque #020307

const params = new URLSearchParams(location.search);
const RAY = params.get('ray') !== '0';
const render = (t, frame) => (RAY ? renderSceneRay(t, frame) : renderScene(t, frame));
const fixed = params.has('t') ? parseFloat(params.get('t')) : null;

function drawAt(t) {
  const frame = Math.round(t * 30);
  const T = (typeof window !== 'undefined') ? (window.__ft || (window.__ft = {})) : {};
  let a = performance.now();
  const img = render(t, frame);
  let b = performance.now(); T.render = +(b - a).toFixed(2);
  composite(img, scene.data);
  let c = performance.now(); T.comp = +(c - b).toFixed(2);
  ctx.putImageData(scene, 0, 0);
  ctx.putImageData(panel, 0, PANEL_Y);
  let d = performance.now(); T.put = +(d - c).toFixed(2);
  drawPanel(ctx, t);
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

const bench = params.has('bench') ? parseInt(params.get('bench'), 10) : 0;
if (bench > 0) {
  drawAt(11.5);
  const T = { render: 0, comp: 0, put: 0, panel: 0 };
  for (let i = 0; i < bench; i++) {
    const t = 11.5 + i * 0.03;
    let a = performance.now();
    const img = render(t, Math.round(t * 30));
    let b = performance.now(); T.render += b - a;
    composite(img, scene.data);
    let c = performance.now(); T.comp += c - b;
    ctx.putImageData(scene, 0, 0); ctx.putImageData(panel, 0, PANEL_Y);
    let d = performance.now(); T.put += d - c;
    drawPanel(ctx, t);
    T.panel += performance.now() - d;
  }
  ctx.save();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 900, 200);
  ctx.fillStyle = '#0f0'; ctx.font = '40px monospace'; ctx.textAlign = 'left';
  const f = (v) => (v / bench).toFixed(1);
  ctx.fillText('render ' + f(T.render) + '  comp ' + f(T.comp), 20, 60);
  ctx.fillText('put ' + f(T.put) + '  panel ' + f(T.panel), 20, 120);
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
