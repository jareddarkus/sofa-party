// The controller, held sideways like a console's: steering or stick under the left thumb, big buttons under the right.
// If the phone's screen will not turn, the controller turns itself.
import { steering, askMotion, granted } from './motion.js';

export const prefs = {
  get tilt() { return localStorage.tilt === '1'; }, set tilt(v) { localStorage.tilt = v ? '1' : ''; },
  get buzz() { return localStorage.buzz !== '0'; }, set buzz(v) { localStorage.buzz = v ? '1' : '0'; },
};
export const buzz = ms => prefs.buzz && navigator.vibrate?.(ms);

const clamp = v => Math.max(-1, Math.min(1, v));
const turned = () => innerHeight > innerWidth;
const orient = () => document.querySelector('.gamepad')?.classList.toggle('turned', turned());
globalThis.addEventListener?.('resize', orient);

// a finger's position inside an element, measured the way the player sees it
function within(el, e) {
  const r = el.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  return turned() ? [dy / (r.height / 2), -dx / (r.width / 2)] : [dx / (r.width / 2), dy / (r.height / 2)];
}

const KART = { drift: 'Derrape', jump: 'Salto', item: 'Objeto' };

export function gamepad(main, v, io) {
  const kart = !!v.kart, tilt = kart && prefs.tilt;
  let value = [0, 0], sent = 0, brake = false;
  const send = force => {
    const out = [value[0], brake ? 1 : kart ? 0 : value[1]];
    if (force || performance.now() - sent > 50) { sent = performance.now(); io.send({ stick: out }); }
  };

  const left = tilt ? `<div class="wheel"><div id="rim"><i></i></div><b>Gira el móvil como un volante</b></div>`
    : kart ? `<div class="steer" id="steer"><span>◀</span><span>▶</span><div id="knob"></div></div>`
    : `<div class="joy" id="steer"><div id="knob"></div></div>`;
  const button = (b, i) => kart
    ? `<button class="round k-${b.id}" data-p="${b.id}"><small>${KART[b.id]}</small></button>`
    : `<button class="round n${i}" data-p="${b.id}"><small>${b.label.replace(/^\P{L}+/u, '')}</small></button>`;
  main.innerHTML = `<div class="gamepad ${kart ? 'kart' : ''}" data-live="1">
    <header><button data-settings aria-label="Ajustes"><svg class="gear" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.6"/><circle cx="8" cy="16" r="2.6"/></svg></button><div class="head"></div></header>
    <div class="leftside">${left}</div>
    <div class="buttons count${(v.buttons ?? []).length}">${(v.buttons ?? []).map(button).join('')}${kart ? '<button class="round k-brake" data-brake><small>Freno</small></button>' : ''}</div>
  </div>`;
  orient();
  updatePad(main, v);

  const base = main.querySelector('#steer'), knob = main.querySelector('#knob');
  if (base) {
    let finger = null;
    const move = (e, force) => {
      let [x, y] = within(base, e);
      if (kart) { x = clamp(x * 1.15); y = 0; }
      else { const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } }
      // small movements steer gently, the far ends steer fully
      value = [+(kart ? Math.sign(x) * Math.abs(x) ** 1.4 : x).toFixed(2), +y.toFixed(2)];
      knob.style.translate = `${x * (base.clientWidth - knob.clientWidth) / 2}px ${y * (base.clientHeight - knob.clientHeight) / 2}px`;
      send(force);
    };
    const release = () => { finger = null; knob.style.translate = ''; value = [0, 0]; send(true); };
    base.onpointerdown = e => { finger = e.pointerId; base.setPointerCapture(finger); move(e, true); };
    base.onpointermove = e => { if (e.pointerId === finger) move(e); };
    base.onpointerup = base.onpointercancel = release;
  }
  const rim = main.querySelector('#rim');
  steering(rim && ((turn, angle) => {
    if (!rim.isConnected) return steering(null);
    value = [+turn.toFixed(2), 0];
    rim.style.rotate = `${Math.max(-75, Math.min(75, angle * 1.6))}deg`;
    send();
  }));
  // no sensors yet: any touch asks for them
  if (tilt && !granted()) main.querySelector('.gamepad').addEventListener('pointerdown', () => askMotion(), { once: true });

  for (const b of main.querySelectorAll('[data-p], [data-brake]')) {
    const id = b.dataset.p, held = !id || v.buttons.find(x => x.id === id)?.hold;
    const set = down => {
      b.classList.toggle('down', down);
      if (!id) { brake = down; send(true); }
      else if (down) io.send({ press: id, ...(held && { down: true }) });
      else if (held) io.send({ press: id, down: false });
    };
    b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); buzz(20); set(true); };
    b.onpointerup = b.onpointercancel = () => set(false);
  }
}

export function updatePad(main, v) {
  const head = main.querySelector('.gamepad .head');
  if (!head) return;
  head.innerHTML = '';
  head.append(Object.assign(document.createElement('h2'), { textContent: (v.kart ? v.kart.status : v.title ?? '').replace(/^[^\p{L}\d¡¿]+/u, '') }));
  if (!v.kart && v.text) head.append(Object.assign(document.createElement('p'), { textContent: v.text }));
  const item = main.querySelector('.k-item');
  if (item) {
    item.classList.toggle('full', !!v.kart.name);
    item.innerHTML = `<small>${v.kart.name || 'Objeto'}</small>`;
  }
}
