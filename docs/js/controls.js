// Draws whatever controller the TV asks for.
import { LOCK_MS } from './howto.js';
import { pointerBar, pointerOff } from './pointer.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const head = v => (v.title ? `<h2>${esc(v.title)}</h2>` : '') + (v.text ? `<p>${esc(v.text)}</p>` : '');
const card = c => c === '??' ? '<span class="playing">?</span>' : `<span class="playing ${/[♥♦]/.test(c) ? 'red' : ''}">${esc(c)}</span>`;

// the pictures are on the TV; the phone only has "¡Vamos!", which unlocks after a moment
function howto(main, v, io) {
  main.className = 'center enter';
  main.innerHTML = `<div class="howto"><h2>${esc(v.title)}</h2><p>Mira las instrucciones en la tele.</p></div>` + (v.ready
    ? '<p class="waiting">✅ ¡Listo! Esperando a los demás…</p>'
    : `<button class="primary locked" data-go disabled style="--lock:${LOCK_MS}ms">¡Vamos!</button>`);
  const go = main.querySelector('[data-go]');
  if (!go) return;
  setTimeout(() => go.disabled = false, LOCK_MS);
  go.onclick = () => { go.disabled = true; go.classList.remove('locked'); io.act('ready'); };
}

export function renderView(main, v, io) {
  // continuous controls stay in place while only their text changes
  const signature = v.k + JSON.stringify(v.buttons ?? '') + (v.hold ?? '') + (v.round ?? '');
  if (['stick', 'swing', 'aim', 'draw'].includes(v.k) && main.dataset.sig === signature && main.firstElementChild?.dataset.live) {
    const h = main.querySelector('.head');
    if (h) h.innerHTML = head(v);
    return;
  }
  main.dataset.sig = signature;
  if (v.k !== 'home' && v.k !== 'results') pointerOff();
  main.classList.remove('enter');
  void main.offsetWidth;
  main.className = (['msg', 'buttons', 'results'].includes(v.k) ? 'center ' : '') + 'enter';
  const set = html => { main.innerHTML = `<div class="head" data-live="1">${head(v)}</div>${html}`; };

  if (v.k === 'msg') {
    set((v.cards ? `<div class="cards">${v.cards.map(card).join('')}</div>` : '') + '');
  }
  else if (v.k === 'howto') howto(main, v, io);
  else if (v.k === 'home') home(main, v, io);
  else if (v.k === 'results') {
    set(v.leader ? `<div class="opts">${v.last ? '<button class="primary" data-a="newmatch">🔄 Partida nueva</button>' : '<button class="primary" data-a="menu">➡️ Siguiente juego</button><button data-a="again">🔁 Repetir juego</button>'}<button data-a="lobby">🏠 Sala</button></div>` : '<p>Mira la tele.</p>');
    main.querySelectorAll('[data-a]').forEach(b => b.onclick = () => io.act(b.dataset.a));
    pointerBar(main, io, v.leader);
  } else if (v.k === 'buttons' || v.k === 'cards') {
    set(`${v.cards ? `<div class="cards">${v.cards.map(card).join('')}</div>` : ''}${v.info ? `<p><b>${esc(v.info)}</b></p>` : ''}
      <div class="opts ${v.two ? 'two' : ''}">${(v.options ?? []).map((o, i) => `<button data-i="${i}" ${o.disabled ? 'disabled' : ''} ${o.color ? `style="background:${o.color};border-color:${o.color};color:#fff"` : ''}>${esc(o.label)}</button>`).join('')}</div>`);
    main.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
      io.send({ a: v.options[+b.dataset.i].id });
      if (!v.stay) main.querySelectorAll('[data-i]').forEach(x => x.disabled = true);
    });
  } else if (v.k === 'grid') {
    set(`<div class="grid ${v.tight ? 'tight' : ''}" style="grid-template-columns:repeat(${v.cols},1fr)">${v.cells.map((c, i) =>
      `<button data-i="${i}" class="${c.sel ? 'sel' : ''} ${c.hint ? 'hint' : ''}" style="${c.bg ? `background:${c.bg};` : ''}${c.fg ? `color:${c.fg};` : ''}" ${c.on ? '' : 'disabled'}>${c.disc ? `<i class="disc" style="background:${c.disc[0]};color:${c.disc[2]}">${esc(c.t)}</i>` : esc(c.t)}</button>`).join('')}</div>`);
    main.querySelectorAll('[data-i]').forEach(b => b.onclick = () => io.send({ cell: +b.dataset.i }));
  } else if (v.k === 'map') {
    const hex = (x, y) => Array.from({ length: 6 }, (_, i) => `${(x + 11 * Math.cos(Math.PI / 3 * i + Math.PI / 6)).toFixed(1)},${(y + 11 * Math.sin(Math.PI / 3 * i + Math.PI / 6)).toFixed(1)}`).join(' ');
    set(`<svg class="map" viewBox="-60 -55 120 110">${v.cells.map((c, i) => `<g data-i="${i}" data-on="${c.on ? 1 : 0}" opacity="${c.on || c.sel ? 1 : .6}">
      <polygon points="${hex(c.x, c.y)}" fill="${c.bg}" stroke="${c.sel ? '#f7d154' : c.on ? '#4a3428' : '#fff'}" stroke-width="${c.sel ? 2.5 : c.on ? 1.4 : .8}"/>
      <text x="${c.x}" y="${c.y + 3}" text-anchor="middle" font-size="9" font-weight="900" fill="#fff">${esc(c.t)}</text></g>`).join('')}</svg>
      <div class="opts">${(v.options ?? []).map(o => `<button data-a="${o.id}">${esc(o.label)}</button>`).join('')}</div>`);
    main.querySelectorAll('[data-i]').forEach(g => g.onclick = () => g.dataset.on === '1' && io.send({ cell: +g.dataset.i }));
    main.querySelectorAll('[data-a]').forEach(b => b.onclick = () => io.send({ a: b.dataset.a }));
  } else if (v.k === 'text') {
    set(`<input id="t" maxlength="${v.max ?? 40}" placeholder="${esc(v.placeholder)}" autocomplete="off"><button class="primary" id="s">Enviar</button>`);
    const input = main.querySelector('#t');
    const submit = () => { if (input.value.trim()) { io.send({ text: input.value.trim() }); input.value = ''; input.focus(); } };
    main.querySelector('#s').onclick = submit;
    input.onkeydown = e => e.key === 'Enter' && submit();
  } else if (v.k === 'draw') drawing(main, set, io);
  else if (v.k === 'swing') swing(main, set, v, io);
  else if (v.k === 'aim') aim(main, set, io);
  else if (v.k === 'stick') stick(main, set, v, io);
}

function home(main, v, io) {
  main.className = v.screen === 'menu' && v.leader ? '' : 'center';
  if (!v.leader) {
    main.innerHTML = `<h1>${v.screen === 'menu' ? '🎮' : '🛋️'}</h1><h2>${v.screen === 'menu' ? 'Eligiendo juego…' : '¡Estás dentro!'}</h2><p>Mira la tele.</p><button data-a="wave">🙌 Saludar</button>`;
  } else if (v.screen === 'menu') {
    main.innerHTML = `<h2>Elige juego 👑</h2><div class="opts two">${v.games.map(g => `<button data-a="play" data-arg="${g.id}">${g.icon}<br><small>${esc(g.name)}</small></button>`).join('')}</div><button data-a="lobby">⬅ Sala</button>`;
  } else {
    main.innerHTML = `<h2>Mandas tú 👑</h2><div class="opts"><button class="primary" data-a="menu">🎮 Elegir juego</button><button data-a="bot">🤖 Añadir bot</button><button data-a="unbot">➖ Quitar bot</button><button data-a="wave">🙌 Saludar</button></div>`;
  }
  main.dataset.sig = '';
  main.querySelectorAll('[data-a]').forEach(b => b.onclick = () => io.act(b.dataset.a, b.dataset.arg));
  pointerBar(main, io, v.leader);
}

function drawing(main, set, io) {
  const colors = ['#222222', '#ef6f6c', '#f6a04d', '#f7d154', '#5aa84f', '#4f8fe0', '#8d7bd6', '#8a5a44', '#ffffff'];
  set(`<canvas id="drawpad" width="800" height="600"></canvas>
    <div class="palette">${colors.map(c => `<button class="swatch" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
    <div class="palette"><button data-w="4">Fino</button><button data-w="10">Medio</button><button data-w="26">Gordo</button><button data-x="clear">🗑️ Borrar</button></div>`);
  const canvas = main.querySelector('#drawpad'), g = canvas.getContext('2d');
  let color = colors[0], width = 10, points = null, sent = 0;
  const at = e => { const r = canvas.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(3), +((e.clientY - r.top) / r.height).toFixed(3)]; };
  const line = (a, b) => { g.strokeStyle = color; g.lineWidth = width * 1.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0] * 800, a[1] * 600); g.lineTo(b[0] * 800 + .1, b[1] * 600); g.stroke(); };
  const flush = () => { if (points?.length) io.send({ stroke: points, color, w: width }); };
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); points = [at(e)]; line(points[0], points[0]); sent = performance.now(); };
  canvas.onpointermove = e => {
    if (!points) return;
    const p = at(e);
    line(points[points.length - 1], p);
    points.push(p);
    if (performance.now() - sent > 90) { flush(); points = [p]; sent = performance.now(); }
  };
  canvas.onpointerup = canvas.onpointercancel = () => { flush(); points = null; };
  main.querySelectorAll('[data-c]').forEach(b => b.onclick = () => color = b.dataset.c);
  main.querySelectorAll('[data-w]').forEach(b => b.onclick = () => width = +b.dataset.w);
  main.querySelector('[data-x]').onclick = () => { g.clearRect(0, 0, 800, 600); io.send({ clear: true }); };
}

// ---------- motion ----------
let motionOn = false;
async function enableMotion() {
  if (typeof DeviceMotionEvent === 'undefined') return false;
  if (DeviceMotionEvent.requestPermission) {
    try { if (await DeviceMotionEvent.requestPermission() !== 'granted') return false; } catch { return false; }
  }
  return motionOn = true;
}
let onMotion = null;
globalThis.addEventListener?.('devicemotion', e => onMotion?.(e));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// hold: true = hold the pad, swing, let go (bowling, golf-like). false = just swing at the right moment.
function swing(main, set, v, io) {
  set(`${!motionOn ? '<button id="mo" class="primary">📱 Usar el movimiento del móvil</button>' : ''}
    <div class="pad" id="pad"><span>${v.hold ? 'Mantén el dedo aquí, haz el gesto y suelta<br><small>o desliza hacia arriba</small>' : '¡Mueve el móvil como una raqueta!<br><small>o desliza el dedo</small>'}</span></div>`);
  const pad = main.querySelector('#pad');
  main.querySelector('#mo')?.addEventListener('click', async e => { if (await enableMotion()) e.target.remove(); else e.target.textContent = 'Sin sensor: desliza el dedo'; });
  let holding = null, peak = null, cool = 0;
  const fire = (power, dir, spin) => {
    cool = performance.now() + 450;
    pad.classList.add('active');
    setTimeout(() => pad.classList.remove('active'), 180);
    navigator.vibrate?.(30);
    io.send({ swing: { power: clamp(power, .1, 1), dir: clamp(dir, -1, 1), spin: clamp(spin, -1, 1) } });
  };
  onMotion = e => {
    if (!pad.isConnected) { onMotion = null; return; }
    const a = e.acceleration?.x != null ? e.acceleration : e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    const g = e.acceleration?.x != null ? 0 : 9.8;
    const force = Math.max(0, Math.hypot(a.x, a.y, a.z) - g);
    const rot = e.rotationRate ?? {};
    if (v.hold) {
      if (holding && force > (peak?.force ?? 4)) peak = { force, dir: -(rot.alpha ?? 0) / 300 || a.x / 15, spin: (rot.gamma ?? 0) / 400 };
    } else if (force > 11 && performance.now() > cool) {
      cool = performance.now() + 120;          // wait a moment for the true peak
      let best = { force, x: a.x, spin: rot.gamma ?? 0 };
      onMotionPeak = s => { if (s.force > best.force) best = s; };
      setTimeout(() => { onMotionPeak = null; fire((best.force - 8) / 25, best.x / 18, best.spin / 400); }, 100);
    } else onMotionPeak?.({ force, x: a.x, spin: rot.gamma ?? 0 });
  };
  let onMotionPeak = null;
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); holding = { x: e.clientX, y: e.clientY, t: performance.now() }; peak = null; pad.classList.add('active'); };
  pad.onpointerup = e => {
    if (!holding) return;
    pad.classList.remove('active');
    const dx = e.clientX - holding.x, dy = e.clientY - holding.y, dt = Math.max(60, performance.now() - holding.t), dist = Math.hypot(dx, dy);
    holding = null;
    if (performance.now() < cool) return;
    if (peak) fire((peak.force - 4) / 22, peak.dir, peak.spin);
    else if (dist > 30) fire(dist / Math.min(dt, 450) / 2, dx / 130, dx * (dy < 0 ? .002 : -.002));
    else if (!v.hold) fire(.6, 0, 0);
  };
}

function aim(main, set, io) {
  set('<div class="pad" id="pad"><span>Toca y arrastra para apuntar.<br>Cuanto más aguantes, más tensas.<br>Suelta para disparar 🏹</span></div>');
  const pad = main.querySelector('#pad');
  let start = null, sent = 0;
  const at = e => ({ x: clamp((e.clientX - start.x) / 160, -1, 1), y: clamp((start.y - e.clientY) / 160, -1, 1) });
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); start = { x: e.clientX, y: e.clientY, t: performance.now() }; pad.classList.add('active'); io.send({ aim: [0, 0] }); };
  pad.onpointermove = e => { if (start && performance.now() - sent > 60) { sent = performance.now(); const p = at(e); io.send({ aim: [p.x, p.y] }); } };
  pad.onpointerup = e => {
    if (!start) return;
    pad.classList.remove('active');
    io.send({ shoot: { ...at(e), power: clamp(.4 + (performance.now() - start.t) / 1800, .4, 1) } });
    start = null;
  };
}

function stick(main, set, v, io) {
  set(`<div class="stickwrap"><div id="stick"><div id="knob"></div></div>
    <div>${(v.buttons ?? []).map(b => `<button class="act primary" data-p="${b.id}">${esc(b.label)}</button>`).join(' ')}</div></div>`);
  const base = main.querySelector('#stick'), knob = main.querySelector('#knob');
  let active = null, sent = 0, value = [0, 0];
  const move = (e, force) => {
    const r = base.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / 80, y = (e.clientY - r.top - r.height / 2) / 80;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    value = [+x.toFixed(2), +y.toFixed(2)];
    knob.style.transform = `translate(${x * 70}px, ${y * 70}px)`;
    if (force || performance.now() - sent > 50) { sent = performance.now(); io.send({ stick: value }); }
  };
  const release = () => { active = null; knob.style.transform = ''; value = [0, 0]; io.send({ stick: value }); };
  base.onpointerdown = e => { active = e.pointerId; base.setPointerCapture(active); move(e, true); };
  base.onpointermove = e => { if (e.pointerId === active) move(e); };
  base.onpointerup = base.onpointercancel = release;
  main.querySelectorAll('[data-p]').forEach(b => {
    const held = v.buttons.find(x => x.id === b.dataset.p)?.hold;
    b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); navigator.vibrate?.(20); io.send({ press: b.dataset.p, ...(held && { down: true }) }); };
    if (held) b.onpointerup = b.onpointercancel = () => io.send({ press: b.dataset.p, down: false });
  });
}
