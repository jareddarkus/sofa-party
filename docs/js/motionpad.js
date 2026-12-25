// Phone controllers for aiming games: turn the phone to aim (the television shows where), then swing.
import { askMotion, granted } from './motion.js';
import { axes, toPlayer, headingOf } from './sword.js';
import { link } from './net.js';

const SPAN = 28 * Math.PI / 180;                                     // turning this far either way reaches the edge
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round = x => Math.round(x * 1000) / 1000;
let orient = null, motion = null;
globalThis.addEventListener?.('deviceorientation', e => orient?.(e));
globalThis.addEventListener?.('devicemotion', e => motion?.(e));

// which way the phone points, left to right, compared with where "Centrar" was pressed
function aimer(root, onAim, lift) {
  let heading = null, reading = null, finger = 0, turned = 0, sent = 9, sentAt = 0, level = null, raised = 0, fingerUp = 0;
  const history = [];
  const value = () => clamp(turned + finger, -1, 1);
  const height = () => clamp(raised + fingerUp, -1, 1);
  const push = force => {
    const now = performance.now(), x = value(), y = height(), both = x + (lift ? y * 7 : 0);
    if (!force && (now - sentAt < 25 || Math.abs(both - sent) < .006)) return;
    sent = both; sentAt = now;
    onAim(x, y);
  };
  orient = e => {
    if (!root.isConnected) { orient = null; return; }
    if (e.beta == null) return;
    reading = axes(e.alpha ?? 0, e.beta, e.gamma ?? 0);
    heading ??= headingOf(reading);
    const [right, up, forward] = toPlayer(reading.top, heading);
    level ??= Math.asin(clamp(up, -1, 1));
    raised = clamp((Math.asin(clamp(up, -1, 1)) - level) / (SPAN * .6), -1.3, 1.3);
    if (Math.hypot(right, forward) > .25) turned = clamp(Math.atan2(right, forward) / SPAN, -1.3, 1.3);
    history.push([performance.now(), value(), height()]);
    if (history.length > 40) history.shift();
    push();
  };
  return {
    value, height,
    at: ms => history.findLast(h => h[0] <= performance.now() - ms) ?? [0, value(), height()],
    // the aim from just before the swing started, so that the swing itself cannot spoil it
    before: ms => history.findLast(h => h[0] <= performance.now() - ms)?.[1] ?? value(),
    nudge: (d, up = 0) => { finger = clamp(finger + d, -1.3, 1.3); fingerUp = clamp(fingerUp + up, -1.3, 1.3); push(); },
    async centre() { await askMotion(); if (reading) { heading = headingOf(reading); turned = raised = 0; level = null; } finger = fingerUp = 0; history.length = 0; push(true); },
  };
}
const shake = e => {
  const a = e.acceleration?.x != null ? e.acceleration : e.accelerationIncludingGravity;
  if (!a || a.x == null) return null;
  return Math.max(0, Math.hypot(a.x, a.y, a.z) - (e.acceleration?.x != null ? 0 : 9.8));
};
const sensorButton = () => granted() ? '' : '<button class="primary" id="mo">Usar el movimiento del móvil</button>';
const wireSensor = main => main.querySelector('#mo')?.addEventListener('click', async e => { if (await askMotion()) e.target.remove(); });
const marker = (el, x) => el.style.left = `${50 + clamp(x, -1, 1) * 46}%`;

export function paddlePad(main, v, io) {
  main.className = '';
  main.innerHTML = `<div class="aimpad" data-live="1">${sensorButton()}
    <div class="aimbar"><i></i></div><p>Gira el móvil para apuntar y haz el golpe.</p>
    <button id="center">Centrar</button>
    <div class="zone" id="pad">Sin sensor: desliza para apuntar y toca para golpear</div></div>`;
  const root = main.querySelector('.aimpad'), pad = root.querySelector('#pad'), dot = root.querySelector('.aimbar i');
  const aim = aimer(root, x => { marker(dot, x); io.send({ aim: round(x) }, true); });
  wireSensor(main);
  root.querySelector('#center').onclick = () => aim.centre();
  let cool = 0, start = 0, peak = 0, held = null;
  const fire = (power, x, delay) => {
    cool = performance.now() + 450;
    navigator.vibrate?.(30);
    // how late this arrives: the wait to measure the swing, plus the trip to the television
    io.send({ swing: { aim: round(clamp(x, -1, 1)), power: round(clamp(power, .1, 1)), lag: round((delay + (link.ms ?? 60) / 2) / 1000) } });
  };
  const loose = () => {
    if (!start) return;
    const delay = performance.now() - start;
    fire((peak - 8) / 22, aim.before(delay + 90), delay);
    start = peak = 0;
  };
  motion = e => {
    if (!root.isConnected) { motion = null; return; }
    const force = shake(e);
    if (force == null || performance.now() < cool) return;
    if (!start && force > 10) { start = performance.now(); peak = force; setTimeout(loose, 60); }
    else if (start) { if (force > peak) peak = force; else if (force < peak * .75) loose(); }   // past the top: go now
  };
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); held = { x: e.clientX, moved: 0 }; };
  pad.onpointermove = e => { if (held) { const d = e.clientX - held.x; held.x = e.clientX; held.moved += Math.abs(d); aim.nudge(d / 130); } };
  pad.onpointerup = () => { if (held && held.moved < 14) fire(.6, aim.value(), 0); held = null; };
}

export function bowlPad(main, v, io) {
  main.className = '';
  main.innerHTML = `<div class="aimpad" data-live="1">${sensorButton()}
    <label>Dónde te pones<input type="range" id="pos" min="-100" max="100" value="0"></label>
    <div class="aimbar"><i></i></div><p>Gira el móvil para apuntar la flecha.</p>
    <button id="center">Centrar</button>
    <div class="zone throw" id="pad">Mantén aquí, balancea el brazo y suelta.<br>Desliza el dedo a un lado para dar efecto.</div></div>`;
  const root = main.querySelector('.aimpad'), pad = root.querySelector('#pad'), dot = root.querySelector('.aimbar i'), pos = root.querySelector('#pos');
  let held = null;
  const setup = () => ({ aim: round(held?.aim ?? aim.value()), pos: pos.value / 100 });
  const aim = aimer(root, x => { marker(dot, x); if (!held) io.send({ set: setup() }, true); });
  wireSensor(main);
  root.querySelector('#center').onclick = () => aim.centre();
  pos.oninput = () => io.send({ set: setup() }, true);
  motion = e => {
    if (!root.isConnected) { motion = null; return; }
    const force = shake(e);
    if (held && force != null && force > held.peak) held.peak = force;
  };
  // the aim is locked the moment the button is held, so swinging the arm does not move it
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); held = { x: e.clientX, y: e.clientY, t: performance.now(), aim: aim.before(120), peak: 0 }; pad.classList.add('active'); io.send({ set: setup() }); };
  pad.onpointerup = e => {
    if (!held) return;
    pad.classList.remove('active');
    const dx = e.clientX - held.x, dy = e.clientY - held.y, ms = Math.max(80, performance.now() - held.t);
    const swung = held.peak > 5, flick = -dy > 60;
    if (swung || flick) {
      navigator.vibrate?.(30);
      io.send({ swing: { ...setup(), power: round(clamp(swung ? (held.peak - 4) / 24 : -dy / Math.min(ms, 500) / 1.6, .15, 1)), spin: round(clamp(dx / 110, -1, 1)) } });
    }
    held = null;
  };
}

// Archery: the phone is the bow hand. Point it to move the sight, hold to draw, let go to shoot.
export function bowPad(main, v, io) {
  main.className = '';
  main.innerHTML = `<div class="aimpad" data-live="1">${sensorButton()}
    <p>Apunta a la tele con el móvil. Mueve la mira girando e inclinando.</p>
    <button id="center">Centrar</button>
    <div class="zone throw" id="pad">Mantén para tensar el arco y suelta para disparar</div></div>`;
  const root = main.querySelector('.aimpad'), pad = root.querySelector('#pad');
  const aim = aimer(root, (x, y) => io.send({ aim: [round(x), round(y)] }, true), true);
  wireSensor(main);
  root.querySelector('#center').onclick = () => aim.centre();
  let held = null, timer;
  pad.onpointerdown = e => {
    pad.setPointerCapture(e.pointerId);
    held = { x: e.clientX, y: e.clientY, t: performance.now() };
    pad.classList.add('active');
    let step = 0;
    timer = setInterval(() => { if (++step <= 4) navigator.vibrate?.(8 + step * 4); }, 250);       // the string getting tighter
  };
  // without a sensor the finger moves the sight while it holds
  pad.onpointermove = e => { if (held) { aim.nudge((e.clientX - held.x) / 200, (held.y - e.clientY) / 200); held.x = e.clientX; held.y = e.clientY; } };
  pad.onpointerup = e => {
    if (!held) return;
    clearInterval(timer);
    pad.classList.remove('active');
    const [, x, y] = aim.at(90);                                      // lifting the finger jogs the phone
    navigator.vibrate?.(40);
    io.send({ shoot: { x: round(x), y: round(y), power: round(clamp(.45 + (performance.now() - held.t) / 1800, .45, 1)) } });
    held = null;
  };
}
