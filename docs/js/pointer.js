// The phone as a Wii-style pointer for the menus: tilt and turn it, or drag on the little pad.
const clamp = v => Math.max(0, Math.min(1, v));
const rad = Math.PI / 180;
let now = null, centre = null, extra = [0, 0];      // sensor direction, the direction that means "middle", finger nudges
let io = null, live = false, sent = [-1, -1], last = 0, listening = false;

const needsAsking = () => typeof DeviceOrientationEvent !== 'undefined' && !!DeviceOrientationEvent.requestPermission;

function position() {
  let x = .5, y = .5;
  if (now && centre) {
    const turn = ((now.yaw - centre.yaw + 540) % 360) - 180;
    x -= turn / 40;                                    // about 20° to each side of the screen
    y -= (now.pitch - centre.pitch) / 28;
  }
  return [clamp(x + extra[0]), clamp(y + extra[1])];
}

function send(force) {
  if (!live || !io) return;
  const [x, y] = position(), t = performance.now();
  if (!force && (t - last < 45 || Math.hypot(x - sent[0], y - sent[1]) < .004)) return;
  last = t;
  sent = [x, y];
  io.point({ p: [+x.toFixed(3), +y.toFixed(3)] });
}

function listen() {
  if (listening) return;
  listening = true;
  addEventListener('deviceorientation', e => {
    if (e.alpha == null || e.beta == null) return;
    // where the top edge of the phone is pointing
    const a = e.alpha * rad, b = e.beta * rad;
    const vx = -Math.sin(a) * Math.cos(b), vy = Math.cos(a) * Math.cos(b), vz = Math.sin(b);
    now = { yaw: Math.atan2(-vx, vy) / rad, pitch: Math.asin(Math.max(-1, Math.min(1, vz))) / rad };
    centre ??= now;
    send();
  });
}

export function pointerOff() { live = false; }

// Adds the pointer controls under whatever menu the phone is showing.
export function pointerBar(main, link, leader) {
  io = link;
  live = true;
  const bar = document.createElement('div');
  bar.className = 'pointerbar';
  bar.innerHTML = `<div class="trackpad">🪄 ${needsAsking() && !listening ? 'Toca para apuntar' : 'Apunta o arrastra'}</div>
    <button data-centre>🎯 Centrar</button>${leader ? '<button class="primary" data-press>👆 Pulsar</button>' : ''}`;
  main.append(bar);
  const pad = bar.querySelector('.trackpad');
  if (!needsAsking()) listen();
  let drag = null;
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY]; };
  pad.onpointermove = e => {
    if (!drag) return;
    const before = position();
    extra = [extra[0] + (e.clientX - drag[0]) / 260, extra[1] + (e.clientY - drag[1]) / 180];
    const after = position();
    if (after[0] === before[0] && (after[0] === 0 || after[0] === 1)) extra[0] -= (e.clientX - drag[0]) / 260;
    if (after[1] === before[1] && (after[1] === 0 || after[1] === 1)) extra[1] -= (e.clientY - drag[1]) / 180;
    drag = [e.clientX, e.clientY];
    send();
  };
  pad.onpointerup = pad.onpointercancel = () => drag = null;
  pad.onclick = async () => {
    if (!needsAsking() || listening) return;
    try { if (await DeviceOrientationEvent.requestPermission() === 'granted') { listen(); pad.textContent = '🪄 Apunta o arrastra'; } } catch { /* no sensor: dragging still works */ }
  };
  bar.querySelector('[data-centre]').onclick = () => { centre = now; extra = [0, 0]; navigator.vibrate?.(20); send(true); };
  bar.querySelector('[data-press]')?.addEventListener('click', () => { send(true); navigator.vibrate?.(20); io.point({ press: 1 }); });
  send(true);
}
