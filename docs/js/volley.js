// The volleyball controller: it reads which way the phone was whipped (up or down) and where it ended
// pointing (left or right), and shows in big what to do right now.
import { askMotion, granted } from './motion.js';
import { axes, toPlayer, headingOf } from './sword.js';

const FAST = 4.5, SLOW = 2;
let listen = null;
globalThis.addEventListener?.('deviceorientation', e => listen?.(e));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MARK = { up: '↑', down: '↓', block: '↑', wait: '·' };

export function updateVolley(main, v) {
  const root = main.querySelector('.volleypad');
  if (!root) return;
  root.dataset.cue = v.cue;
  root.querySelector('b').textContent = MARK[v.cue];
  root.querySelector('h2').textContent = v.title;
  root.querySelector('p').textContent = v.text;
}

export function volleyPad(main, v, io) {
  main.className = '';
  main.innerHTML = `<div class="volleypad" data-live="1">
    <h2></h2><p></p>
    <div class="cue" id="pad"><b></b><span>Toca para centrar</span></div>
    ${granted() ? '' : '<button id="mo">Usar el movimiento del móvil</button>'}</div>`;
  updateVolley(main, v);
  const root = main.querySelector('.volleypad'), pad = main.querySelector('#pad');
  let heading = null, reading = null, last = null, swing = null, quiet = 0;
  const fire = (up, side, power) => {
    quiet = performance.now() + 450;
    pad.classList.add('hit');
    setTimeout(() => pad.classList.remove('hit'), 160);
    navigator.vibrate?.(30);
    io.send({ hit: { up, side: Math.round(clamp(side, -1, 1) * 100) / 100, power: Math.round(clamp(power, 0, 1) * 100) / 100 } });
  };
  // one swing: from the moment the phone turns fast until it slows down
  const finish = () => {
    const s = swing;
    swing = null;
    const rose = s.top - s.from, fell = s.top - s.now;
    fire(fell <= rose, s.side * 1.8, (s.peak - FAST) / 9);
  };
  listen = e => {
    if (!root.isConnected) { listen = null; return; }
    if (e.beta == null) return;
    reading = axes(e.alpha ?? 0, e.beta, e.gamma ?? 0);
    heading ??= headingOf(reading);
    const dir = toPlayer(reading.top, heading), now = performance.now();
    const height = Math.asin(clamp(dir[1], -1, 1));
    if (last) {
      const turned = Math.acos(clamp(dir[0] * last.dir[0] + dir[1] * last.dir[1] + dir[2] * last.dir[2], -1, 1));
      const speed = turned / Math.max(.012, (now - last.t) / 1000);
      if (!swing && speed > FAST && now > quiet) swing = { from: last.height, top: last.height, now: height, side: dir[0], peak: speed, began: now };
      if (swing) {
        swing.top = Math.max(swing.top, height);
        swing.now = height; swing.side = dir[0]; swing.peak = Math.max(swing.peak, speed);
        // sent as soon as the arm has clearly gone somewhere, so the timing is what you felt
        if (speed < SLOW || now - swing.began > 180) finish();
      }
    }
    last = { dir, height, t: now };
  };
  const centre = async () => { await askMotion(); if (reading) { heading = headingOf(reading); last = null; swing = null; } };
  main.querySelector('#mo')?.addEventListener('click', async e => { if (await askMotion()) e.target.remove(); else e.target.textContent = 'Sin sensor: desliza el dedo'; });
  // with no sensor, swipe
  let from = null;
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY }; };
  pad.onpointerup = e => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from = null;
    if (Math.hypot(dx, dy) < 24) return centre();      // a tap on the big circle, a swipe without a sensor
    fire(dy <= 0, dx / 90, Math.hypot(dx, dy) / 240);
  };
}
