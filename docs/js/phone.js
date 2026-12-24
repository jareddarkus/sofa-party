import { logoSVG } from './logo.js';
// The phone: say your name, dress your character, then act as the controller for whatever the TV asks.
import { joinRoom } from './net.js';
import { api } from './api.js';
import { wardrobe } from './wardrobe.js';
import { randomLook, jobs as people } from './avatar.js';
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

// only a name: the character last dressed under it comes back with it
const known = () => JSON.parse(localStorage.looks || '{}');
function remember() {
  localStorage.looks = JSON.stringify({ ...known(), [me.name.toLowerCase()]: me.look });
  api('save', me).catch(() => {});
}

function account() {
  // a page that reloads itself in the middle of the party goes straight back in
  if (sessionStorage.in === code && me.name && me.look) return connect();
  screen(`<h1>¡Hola! 👋</h1>
    <input id="nick" type="search" enterkeyhint="go" maxlength="14" placeholder="Tu apodo" autocomplete="off" autocorrect="off" spellcheck="false" style="text-align:center;font-size:22px;-webkit-appearance:none;appearance:none">
    <button class="primary" id="in">Entrar</button>`);
  main.className = '';                 // at the top, so the keyboard never covers the button
  $('#nick').value = me.name === 'Jugador' ? '' : me.name;
  const join = async () => {
    const name = $('#nick').value.trim();
    if (!name) return $('#nick').focus();
    $('#in').disabled = true;
    const mine = name.toLowerCase() === me.name.toLowerCase() ? me.look : null;
    let look = null;
    try { ({ look } = await api('look', { name })); } catch { /* no server: what this phone remembers will do */ }
    me = { name, look: look ?? known()[name.toLowerCase()] ?? mine };
    store.name = me.name;
    me.look ? connect() : edit();
  };
  $('#in').onclick = join;
  $('#nick').onkeydown = e => e.key === 'Enter' && join();
}

function edit() {
  editing = true;
  header();
  const before = lastView;
  screen('', false);
  wardrobe(main, { name: me.name, look: me.look ?? randomLook() }, async result => {
    editing = false;
    me = { ...result, name: result.name.trim() || me.name };
    store.name = me.name;
    store.look = JSON.stringify(me.look);
    remember();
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
  sessionStorage.in = code;
  remember();
  header();
  waiting();
  conn = joinRoom(code, pid, {
    onHost: up => up ? hello() : editing || screen('<h2>📺 La tele se ha desconectado</h2><p>Ábrela otra vez y volverás solo.</p>'),
    onStatus: up => { if (!up && !editing) screen('<h2>Reconectando…</h2>'); },
    onData: d => {
      if (d.hi) hello();
      if (d.me && 'spanish' in d.me && d.me.spanish !== (localStorage.spanish === '1')) { localStorage.spanish = d.me.spanish ? '1' : ''; return location.reload(); }
      if (d.me && 'tabler' in d.me) { localStorage.tabler = d.me.tabler ? '1' : ''; useTabler(d.me.tabler); }
      if (d.me) { color = d.me.color; leader = d.me.leader; header(); if (!lastView) screen(`<h1>¡Dentro, ${esc(me.name)}!</h1><p>Mira la tele.</p>`); }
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

// keep the phone awake while playing
let lock;
const wake = () => navigator.wakeLock?.request('screen').then(l => lock = l).catch(() => {});
document.addEventListener('pointerdown', () => { if (!lock || lock.released) wake(); });
