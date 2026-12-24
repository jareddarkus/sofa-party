import { logoSVG } from './logo.js';
// The phone: sign in, dress your character, then act as the controller for whatever the TV asks.
import { joinRoom } from './net.js';
import { api } from './api.js';
import { wardrobe } from './wardrobe.js';
import { randomLook, jobs as people } from './avatar.js';
import { run, finish } from './loading.js';
import { renderView } from './controls.js';
import { tr, setSpanish, watch } from './i18n.js';
setSpanish(localStorage.spanish === '1');
watch();

const main = document.getElementById('main');
const params = new URLSearchParams(location.search);
const store = params.get('pid') ? sessionStorage : localStorage;   // ?pid= lets one browser play as several phones
const pid = params.get('pid') || (localStorage.pid ||= Math.random().toString(36).slice(2, 10));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let me = { name: store.name || '', look: JSON.parse(store.look || 'null') };
let user = null, conn = null, code = (params.get('r') || '').toUpperCase(), color = null;
let lastView = null, joined = false, editing = false, leader = false;

const screen = (html, centered = true) => {
  lastView = null;
  main.className = centered ? 'center' : '';
  main.innerHTML = html;
};
const $ = s => main.querySelector(s);
function header() {
  document.getElementById('who').textContent = me.name && joined ? me.name : 'WeParty!';
  document.body.style.setProperty('--me', color || '#eadfc8');
  const playing = lastView && !['home', 'results'].includes(lastView.k);
  document.getElementById('tools').innerHTML = !joined || editing ? '' : (leader && playing ? '<button id="quit">✖ Salir del juego</button> ' : '') + '<button id="edit">👕</button>';
}
document.getElementById('tools').onclick = e => {
  if (e.target.id === 'edit') edit();
  else if (e.target.id === 'quit' && confirm(tr('¿Salir de este juego?'))) conn.send({ act: 'back' });
};

function askCode() {
  screen(`<h1 class="logo">${logoSVG()}</h1><h2>Escribe el código de la tele</h2>
    <input id="code" maxlength="4" autocapitalize="characters" autocomplete="off" style="text-align:center;font-size:40px;letter-spacing:.3em">
    <button class="primary" id="go">Entrar</button>`);
  $('#go').onclick = () => {
    const c = $('#code').value.trim().toUpperCase();
    if (c.length === 4) { code = c; history.replaceState(null, '', `?r=${c}${params.has('local') ? '&local' : ''}`); account(); }
  };
}

async function account() {
  if (localStorage.token && !params.get('pid')) {
    try {
      ({ user } = await api('me'));
      me = { name: user.name, look: user.look ?? me.look };
      return me.look ? connect() : edit();
    } catch { /* fall through to sign-in */ }
  }
  if (store.guest && me.look) return connect();
  screen(`<h1>¡Hola! 👋</h1>
    <input id="login" placeholder="Usuario o correo" autocomplete="username" autocapitalize="none">
    <input id="pass" type="password" placeholder="Contraseña" autocomplete="current-password">
    <div class="error" id="err"></div>
    <button class="primary" id="in">Entrar</button>
    <button id="new">Crear cuenta</button>
    <button id="guest">Jugar como invitado</button>`);
  const sign = async path => {
    try {
      const res = await api(path, { login: $('#login').value, password: $('#pass').value, look: me.look });
      localStorage.token = res.token;
      user = res.user;
      me = { name: user.name, look: user.look ?? me.look };
      me.look && path === 'login' ? connect() : edit();
    } catch (e) { $('#err').textContent = e.message; }
  };
  $('#in').onclick = () => sign('login');
  $('#new').onclick = () => sign('register');
  $('#guest').onclick = () => { store.guest = 1; edit(); };
}

function edit() {
  editing = true;
  header();
  const before = lastView;
  screen('', false);
  wardrobe(main, { name: me.name, look: me.look ?? randomLook() }, async result => {
    editing = false;
    me = result;
    store.name = me.name;
    store.look = JSON.stringify(me.look);
    if (user) api('save', me).catch(() => {});
    if (!conn) return connect();
    hello();
    header();
    if (before) show(before); else waiting();
  });
}

const hello = () => conn.send({ hello: me });
const waiting = () => screen('<h2>Conectando con la tele…</h2>');

function show(view) {
  lastView = view;
  if (editing) return;
  header();
  renderView(main, view, {
    send: g => conn.send({ g }),
    point: m => conn.send(m),
    act: (act, arg) => conn.send({ act, arg }),
    color,
  });
}

function connect() {
  joined = true;
  store.name = me.name ||= 'Jugador';
  store.look = JSON.stringify(me.look);
  header();
  waiting();
  conn = joinRoom(code, pid, {
    onHost: up => up ? hello() : editing || screen('<h2>📺 La tele se ha desconectado</h2><p>Ábrela otra vez y volverás solo.</p>'),
    onStatus: up => { if (!up && !editing) screen('<h2>Reconectando…</h2>'); },
    onData: d => {
      if (d.hi) hello();
      if (d.me && 'spanish' in d.me && d.me.spanish !== (localStorage.spanish === '1')) { localStorage.spanish = d.me.spanish ? '1' : ''; return location.reload(); }
      if (d.me) { color = d.me.color; leader = d.me.leader; header(); if (!lastView) screen(`<h1>¡Dentro, ${esc(me.name)}!</h1><p>Mira la tele.</p>`); }
      if (d.full) screen('<h2>La sala está llena</h2>');
      if (d.view) show(d.view);
      if (d.buzz && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(120);
      if (d.result && user) api('save', { result: d.result }).catch(() => {});
    },
  });
}

header();
// all the characters first, so flipping through them never stutters
run(people(), 0, 1, 4).finally(() => {
  finish();
  code.length === 4 ? account() : askCode();
});

// keep the phone awake while playing
let lock;
const wake = () => navigator.wakeLock?.request('screen').then(l => lock = l).catch(() => {});
document.addEventListener('pointerdown', () => { if (!lock || lock.released) wake(); });
