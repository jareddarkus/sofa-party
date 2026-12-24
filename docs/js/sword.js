// The phone as a sword: its top end is the point. The fused orientation sensor gives where it points,
// and "Centrar" (aimed at the television) says which way forward is.
import { askMotion, granted } from './motion.js';

const RAD = Math.PI / 180;
let listen = null;
globalThis.addEventListener?.('deviceorientation', e => listen?.(e));

// the phone's top end and screen, in the earth's frame (east, north, up)
export function axes(alpha, beta, gamma) {
  const a = alpha * RAD, b = beta * RAD, g = gamma * RAD;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  return {
    top: [-sa * cb, ca * cb, sb],
    face: [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg],
  };
}
// into the player's frame: right, up, forward, with forward = heading (radians from north)
export const toPlayer = (v, heading) => {
  const fx = -Math.sin(heading), fy = Math.cos(heading);
  return [v[0] * fy - v[1] * fx, v[2], v[0] * fx + v[1] * fy];
};
export const headingOf = ({ top, face }) => {
  // the top end says where "forward" is, unless it points at the sky or floor; then the back of the phone does
  const v = Math.hypot(top[0], top[1]) > .35 ? top : [-face[0], -face[1]];
  return Math.atan2(-v[0], v[1]);
};

export function swordPad(main, v, io) {
  main.className = '';
  main.innerHTML = `<div class="swordpad" data-live="1">
    <p>La punta de arriba del móvil es la punta de tu espada.<br>Apunta a la tele y pulsa Centrar.</p>
    ${granted() ? '' : '<button class="primary" id="mo">Usar el movimiento del móvil</button>'}
    <div class="blade" id="pad"><i></i></div>
    <button class="primary" id="center">Centrar</button></div>`;
  const root = main.querySelector('.swordpad'), pad = main.querySelector('#pad'), mark = pad.firstElementChild;
  let heading = null, last = null, lastAt = 0, sent = 0, speed = 0, reading = null;
  const round = list => list.map(x => Math.round(x * 1000) / 1000);
  const send = (b, n) => {
    mark.style.transform = `rotate(${Math.atan2(b[0], b[1])}rad) scaleY(${Math.max(.25, Math.hypot(b[0], b[1]))})`;
    const now = performance.now();
    if (now - sent < 33) return;
    sent = now;
    io.send({ b: round(b), n: n && round(n), s: Math.round(speed * 10) / 10 });
    speed = 0;
  };
  listen = e => {
    if (!root.isConnected) { listen = null; return; }
    if (e.beta == null) return;
    reading = axes(e.alpha ?? 0, e.beta, e.gamma ?? 0);
    heading ??= headingOf(reading);
    const b = toPlayer(reading.top, heading), now = performance.now();
    if (last && now > lastAt) {
      const turned = Math.acos(Math.max(-1, Math.min(1, b[0] * last[0] + b[1] * last[1] + b[2] * last[2])));
      speed = Math.max(speed, turned / Math.max(.012, (now - lastAt) / 1000));
    }
    last = b; lastAt = now;
    send(b, toPlayer(reading.face, heading));
  };
  main.querySelector('#center').onclick = async () => {
    await askMotion();
    if (reading) { heading = headingOf(reading); last = null; }
  };
  main.querySelector('#mo')?.addEventListener('click', async e => { if (await askMotion()) e.target.remove(); else e.target.textContent = 'Sin sensor: desliza el dedo'; });
  // with no sensor, a finger is the sword
  let from = null;
  const finger = e => {
    if (!from) return;
    const r = pad.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2;
    const b = [x, y, Math.sqrt(Math.max(.04, 1 - x * x - y * y))], l = Math.hypot(...b), u = b.map(c => c / l), now = performance.now();
    if (from.u) speed = Math.max(speed, Math.acos(Math.max(-1, Math.min(1, u[0] * from.u[0] + u[1] * from.u[1] + u[2] * from.u[2]))) / Math.max(.012, (now - from.t) / 1000));
    from = { u, t: now };
    send(u);
  };
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); from = {}; finger(e); };
  pad.onpointermove = finger;
  pad.onpointerup = pad.onpointercancel = () => from = null;
}
