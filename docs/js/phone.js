import { logoSVG } from './logo.js';
import { mark } from './version.js';
// The phone: say your name, dress your character, then act as the controller for whatever the TV asks.
import { joinRoom } from './net.js';
import { api } from './api.js';
import { wardrobe } from './wardrobe.js';
import { preset, PEOPLE, jobs as people } from './avatar.js';
import { prefs } from './gamepad.js';
import { askMotion } from './motion.js';
import { run, finish } from './loading.js';
import { useTabler, watchIcons } from './icons.js';
import { renderView } from './controls.js';
import { tr, setSpanish, watch } from './i18n.js';
setSpanish(localStorage.spanish === '1');
watch();
watchIcons();
useTabler(localStorage.tabler === '1');

const main = document.getElementById('main');
const params = new URLSearchParams(location.search);
const store = params.get('pid') ? sessionStorage : localStorage;   // ?pid= lets one browser play as several phones
const pid = params.get('pid') || (localStorage.pid ||= Math.random().toString(36).slice(2, 10));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let me = { name: store.name || '', look: JSON.parse(store.look || 'null') };
let conn = null, code = (params.get('r') || '').toUpperCase(), color = null;
let taken = [], picker = null, picking = false;
let lastView = null, joined = false, editing = false, leader = false;

const screen = (html, centered = true) => {
  lastView = null;
  main.className = centered ? 'center' : '';
  main.innerHTML = html;
  mark();
};
const $ = s => main.querySelector(s);
function header() {
  mark();
  document.getElementById('who').textContent = me.name && joined ? me.name : 'WeParty!';
  document.body.style.setProperty('--me', color || '#eadfc8');
  document.getElementById('tools').innerHTML = !joined || editing ? '' : '<button data-settings aria-label="Ajustes"><svg class="gear" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.6"/><circle cx="8" cy="16" r="2.6"/></svg></button>';
}

// the phone's own settings: opened from the header, or from the corner of the controller
function settingsSheet() {
  const playing = lastView && !['home', 'results'].includes(lastView.k);
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  const draw = () => {
    const row = (key, name, off, on) => `<div class="row"><b>${name}</b><span><button data-set="${key}:" aria-pressed="${!prefs[key]}">${off}</button><button data-set="${key}:1" aria-pressed="${prefs[key]}">${on}</button></span></div>`;
    sheet.innerHTML = `<div class="card"><h2>Ajustes</h2>
      ${row('tilt', 'Volante', 'Palanca', 'Giroscopio')}
      ${row('buzz', 'Vibración', 'No', 'Sí')}
      ${playing ? '' : '<button data-do="edit">Cambiar personaje</button>'}
      ${leader && playing ? '<button class="warn" data-do="quit">Salir del juego</button>' : ''}
      <button class="primary" data-do="close">Cerrar</button></div>`;
  };
  sheet.onclick = async e => {
    const b = e.target.closest('button');
    if (!b) return e.target === sheet && sheet.remove();
    if (b.dataset.set) {
      const [key, on] = b.dataset.set.split(':');
      if (key === 'tilt' && on) await askMotion();
      prefs[key] = !!on;
      draw();
      if (lastView?.k === 'stick') { main.dataset.sig = ''; show(lastView); main.querySelector('.gamepad')?.append(sheet); }
      return;
    }
    sheet.remove();
    if (b.dataset.do === 'edit') edit();
    else if (b.dataset.do === 'quit' && confirm(tr('¿Salir de este juego?'))) conn.send({ act: 'back' });
  };
  draw();
  (main.querySelector('.gamepad') ?? document.body).append(sheet);
}
document.addEventListener('click', e => { if (e.target.closest('[data-settings]')) settingsSheet(); });

function askCode() {
  screen(`<h1 class="logo">${logoSVG()}</h1><h2>Escribe el código de la tele</h2>
    <input id="code" maxlength="4" autocapitalize="characters" autocomplete="off" style="text-align:center;font-size:40px;letter-spacing:.3em">
    <button class="primary" id="go">Entrar</button>`);
  $('#go').onclick = () => {
    const c = $('#code').value.trim().toUpperCase();
    if (c.length === 4) { code = c; history.replaceState(null, '', `?r=${c}${params.has('local') ? '&local' : ''}`); account(); }
  };
}

// only a name: the character last picked under it comes back with it
const known = () => JSON.parse(localStorage.looks || '{}');
function remember() {
  if (!me.look) return;
  localStorage.looks = JSON.stringify({ ...known(), [me.name.toLowerCase()]: me.look });
  api('save', me).catch(() => {});
}
const mine = look => look && PEOPLE.includes(look.id) ? preset(look.id) : null;

function account() {
  // a page that reloads itself in the middle of the party goes straight back in
  if (sessionStorage.in === code && me.name && mine(me.look)) return connect();
  screen(`<h1>¡Hola!</h1>
    <input id="nick" type="search" enterkeyhint="go" maxlength="14" placeholder="Tu apodo" autocomplete="off" autocorrect="off" spellcheck="false" style="text-align:center;font-size:22px;-webkit-appearance:none;appearance:none">
    <button class="primary big" id="in">Entrar</button>`);
  main.className = '';                 // at the top, so the keyboard never covers the button
  $('#nick').value = me.name === 'Jugador' ? '' : me.name;
  const join = async () => {
    const name = $('#nick').value.trim();
    if (!name) return $('#nick').focus();
    askMotion();                       // first thing, while the tap still counts
    $('#in').disabled = true;
    const before = name.toLowerCase() === me.name.toLowerCase() ? me.look : null;
    let look = null;
    try { ({ look } = await api('look', { name })); } catch { /* no server: what this phone remembers will do */ }
    me = { name, look: mine(look) ?? mine(known()[name.toLowerCase()]) ?? mine(before) };
    store.name = me.name;
    picking = !me.look;
    connect();
  };
  $('#in').onclick = join;
  $('#nick').onkeydown = e => { if (e.key === 'Enter') join(); };      // returning false here would swallow every other key
}

function edit() {
  editing = true;
  header();
  const before = lastView;
  screen('', false);
  lastView = before;
  picker = wardrobe(main, { id: me.look?.id, taken }, look => {
    editing = picking = false;
    picker = null;
    me.look = look;
    store.look = JSON.stringify(me.look);
    remember();
    hello();
    header();
    if (lastView) show(lastView); else inside();
  });
}
const inside = () => screen(`<h1>¡Dentro, ${esc(me.name)}!</h1><p>Mira la tele.</p>`);

// while still choosing, the television lends you somebody free
const hello = () => conn.send({ hello: picking ? { name: me.name, look: null } : me });
const waiting = () => screen('<h2>Conectando con la tele…</h2>');

function show(view) {
  lastView = view;
  if (editing) return;
  header();
  renderView(main, view, {
    send: (g, live) => conn.send({ g }, live),
    point: m => conn.send(m, !!m.p),
    act: (act, arg) => conn.send({ act, arg }),
    color,
  });
}

function connect() {
  joined = true;
  store.name = me.name ||= 'Jugador';
  store.look = JSON.stringify(me.look);
  sessionStorage.in = code;
  remember();
  header();
  waiting();
  conn = joinRoom(code, pid, {
    // shown beside the version, so a slow connection can be told apart from a slow game
    onLink: l => mark(`${l.direct ? 'WiFi' : 'Internet'} ${Math.round(l.ms)} ms`),
    onHost: up => up ? hello() : editing || screen('<h2>La tele se ha desconectado</h2><p>Ábrela otra vez y volverás solo.</p>'),
    onStatus: up => { if (!up && !editing) screen('<h2>Reconectando…</h2>'); },
    onData: d => {
      if (d.hi) hello();
      if (d.me && 'spanish' in d.me && d.me.spanish !== (localStorage.spanish === '1')) { localStorage.spanish = d.me.spanish ? '1' : ''; return location.reload(); }
      if (d.me && 'tabler' in d.me) { localStorage.tabler = d.me.tabler ? '1' : ''; useTabler(d.me.tabler); }
      if (d.me) {
        color = d.me.color; leader = d.me.leader; taken = d.me.taken ?? [];
        header();
        if (picker) picker.update(taken);
        else if (picking) { me.look = preset(d.me.who); edit(); }
        else {
          // somebody got there first with your character
          if (d.me.who && me.look?.id !== d.me.who) { me.look = preset(d.me.who); store.look = JSON.stringify(me.look); }
          if (!lastView) inside();
        }
      }
      if (d.full) screen('<h2>La sala está llena</h2>');
      if (d.view) show(d.view);
      if (d.buzz && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(120);
    },
  });
}

header();
// all the characters first, so flipping through them never stutters
run(people(), 0, 1, 4).finally(() => {
  finish();
  code.length === 4 ? account() : askCode();
});

document.addEventListener('pointerup', () => askMotion(), { once: true });      // after a reload, the first touch asks

// keep the phone awake while playing
let lock;
const wake = () => navigator.wakeLock?.request('screen').then(l => lock = l).catch(() => {});
document.addEventListener('pointerdown', () => { if (!lock || lock.released) wake(); });

// Two thumbs on a controller are not a pinch. iPhones ignore "user-scalable=no", so the gestures are refused here.
const stop = e => e.cancelable && e.preventDefault();
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(type, stop, { passive: false });
const CONTROLS = '.gamepad [data-p], .gamepad .leftside, .swordpad .blade, .volleypad .cue, .aimpad .zone';
for (const type of ['touchstart', 'touchmove']) document.addEventListener(type, e => {
  if (e.touches.length > 1 || e.target.closest?.(CONTROLS)) stop(e);
}, { passive: false });

// and if the page was left zoomed in (Safari remembers it even after reloading), put it back
function unzoom() {
  if ((window.visualViewport?.scale ?? 1) < 1.02) return;
  const meta = document.querySelector('meta[name=viewport]'), normal = meta.content;
  meta.content = 'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1.0001,user-scalable=no,viewport-fit=cover';
  setTimeout(() => { meta.content = normal; scrollTo(0, 0); }, 120);
}
unzoom();
addEventListener('pageshow', unzoom);
window.visualViewport?.addEventListener('resize', unzoom);
document.addEventListener('touchend', () => setTimeout(unzoom, 50), { passive: true });
