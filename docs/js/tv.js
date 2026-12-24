// The TV: owns the room, the 3D screen, the menu and the running game.
import { Stage, THREE } from './stage.js';
import { createAvatar, randomLook, preload } from './avatar.js';
import { stepsHTML, LOCK_MS } from './howto.js';
import { createCursors } from './cursors.js';
import { createMatch } from './engine.js';
import { hostRoom } from './net.js';
import { PLAYER_COLORS } from './config.js';
import { GAMES, loadGame, GROUPS } from './games/index.js';
import * as audio from './audio.js';
import { createScenery } from './scenery.js';
import qrcode from '../vendor/qrcode.mjs';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- 3D ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, .1, 300);
renderer.toneMapping = THREE.NeutralToneMapping;
// amber light from the sun and sky, violet bounce from below: shadows come out purple
const hemi = new THREE.HemisphereLight(0xfff0d6, 0x8267c9, 1.75);
const violet = new THREE.AmbientLight(0x7c62d6, .55);
const rim = new THREE.DirectionalLight(0xbda8ff, .9);
rim.position.set(-9, 7, -10);
const sun = new THREE.DirectionalLight(0xffcf8a, 2.5);
scene.add(hemi, violet, rim);
sun.position.set(6, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 50 });
sun.shadow.bias = -.0005;
sun.shadow.normalBias = .03;
scene.add(sun);
const stage = new Stage(look => createAvatar(look));
scene.add(stage.root);
scene.fog = new THREE.Fog(0xffe3bd, 45, 150);

let scenery = null;
// the stadium round whatever set is on stage now
function dress(name) {
  if (scenery) {
    scene.remove(scenery.root);
    scenery.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });    // free the old stadium
  }
  scenery = createScenery(name, stage);
  scene.add(scenery.root);
  const night = scenery.night;
  hemi.intensity = night ? .85 : 1.75;
  sun.intensity = night ? .9 : 2.5;
  sun.color.set(night ? 0xaebcff : 0xffcf8a);
  scene.fog.color.set(scenery.colors.low);
  renderer.toneMappingExposure = night ? 1.1 : 1;
}
// what the audience does about each thing that happens
const REACT = {
  win: ['big', ['cheer-big', 'applause']], goal: ['big', ['cheer-big']], pins: ['cheer', ['cheer']], bell: ['clap', ['applause-light']],
  good: ['clap', ['applause-light']], bad: ['sad', ['aww']], fall: ['ooh', ['ooh']], howl: ['ooh', ['ooh']],
};
function react(name) {
  const what = REACT[name];
  if (!what) return;
  scenery?.react(what[0]);
  what[1].forEach(s => audio.crowd(s, s === 'applause-light' ? .6 : 1));
}
const eye = new THREE.Vector3(0, 8, 14), look = new THREE.Vector3(0, 1, 0);

let flight = 0, clock = 0, shake = 0, nextEmote = 3;
// swoop in from the side whenever the set changes
function flyIn() {
  const from = stage.eye.clone().sub(stage.look).applyAxisAngle(new THREE.Vector3(0, 1, 0), .6).multiplyScalar(1.3);
  eye.copy(stage.look).add(from).y += 2.5;
  look.copy(stage.look);
  stage.snap = false;
  flight = 2;
}
function confetti(amount = 90) {
  const fx = $('#fx');
  for (let i = 0; i < amount; i++) {
    const bit = document.createElement('i');
    bit.style.cssText = `left:${Math.random() * 100}%;background:${PLAYER_COLORS[i % PLAYER_COLORS.length]};animation-duration:${1.8 + Math.random() * 1.6}s;animation-delay:${Math.random() * .5}s;--drift:${Math.random() * 16 - 8}vw`;
    fx.append(bit);
    setTimeout(() => bit.remove(), 4200);
  }
}
const SHAKE = { goal: .5, pins: .3, fall: .35, hit: .08, dice: .1 };

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1.6 ? 35 * Math.min(1.6, 1.6 / camera.aspect) : 35;   // keep the width on squarer screens
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- room ----------
const newCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
const code = sessionStorage.code ||= newCode();
const key = sessionStorage.key ||= Math.random().toString(36).slice(2);
const joinUrl = new URL(`p.html?r=${code}${params.has('local') ? '&local' : ''}`, location.href).href;

let players = [];
let screen = 'lobby', match = null, gameId = null, botCount = 0, intro = false;
const humans = () => players.filter(p => !p.bot);
const leader = () => humans().find(p => p.connected)?.id;
const freeColor = () => PLAYER_COLORS.find(c => !players.some(p => p.color === c)) ?? '#888';

const room = hostRoom(code, key, {
  onJoin: id => room.send(id, { hi: true }),
  onLeave: id => {
    const p = players.find(p => p.id === id);
    if (!p) return;
    p.connected = false;
    match?.input(id, { stick: [0, 0] });      // nobody keeps running after their phone drops
    refresh();
    checkReady();                              // and nobody waits for them
    cursors.drop(id);
  },
  onData: (id, msg) => onPhone(id, msg),
  onStatus: up => { document.body.dataset.online = up; },
});

function onPhone(id, msg) {
  let player = players.find(p => p.id === id);
  if (msg.hello) {
    const h = msg.hello;
    if (!player) {
      if (humans().length >= 8) return room.send(id, { full: true });
      player = { id, color: freeColor(), bot: false };
      players.push(player);
      audio.sfx('join');
    }
    Object.assign(player, { name: String(h.name || 'Jugador').slice(0, 14), look: h.look, connected: true });
    room.send(id, { me: { color: player.color, name: player.name, leader: id === leader() } });
    if (match) {
      if (match.views.has(id)) match.resend(id);
      else room.send(id, { view: { k: 'msg', title: '¡Ya casi!', text: 'Entras en la siguiente partida.' } });
    } else refresh();
    return;
  }
  if (!player) return room.send(id, { hi: true });
  if (msg.g) { if (!intro) match?.input(id, msg.g); }
  else if (msg.p) cursors.move(player, msg.p[0], msg.p[1]);
  else if (msg.press) cursors.press(id);
  else if (msg.act === 'ready') confirmReady(id);
  else if (msg.act && (id === leader() || msg.act === 'wave')) action(msg.act, msg.arg, id);
}

// ---------- screens ----------
function phoneView() {
  if (screen === 'results') return results.view;
  return { k: 'home', screen, games: GAMES.map(({ id, name, icon }) => ({ id, name, icon })) };
}
function sendHome(p) {
  if (!p.bot && p.connected) room.send(p.id, { view: { ...phoneView(), leader: p.id === leader() } });
}

let lobbyActors = new Map();
function lobbyScene() {
  stage.clear();
  lobbyActors = new Map();
  stage.floor('#9fd07a', 30);
  dress('lobby');
  stage.camera([0, 4.2, 13.5], [-2.2, 1.2, 0], true);
  flyIn();
}
function lobbyCrowd() {
  for (const [id, actor] of lobbyActors) if (!players.some(p => p.id === id)) {
    stage.root.remove(actor.group);
    stage.actors.splice(stage.actors.indexOf(actor), 1);
    lobbyActors.delete(id);
  }
  players.forEach((p, i) => {
    let actor = lobbyActors.get(p.id);
    if (!actor) {
      actor = stage.actor(p);
      actor.place(9, 0, 1);
      lobbyActors.set(p.id, actor);
    } else if (actor.avatar && actor.player.look !== p.look) actor.avatar.set(p.look);
    actor.player = p;
    const x = -.5 + (i % 4) * 1.9, z = i < 4 ? 1.2 : -1.4;
    if (Math.hypot(actor.group.position.x - x, actor.group.position.z - z) > .05) actor.walkTo(x, z, 3.2, () => actor.face(x * .4, 14).play('Cheer', true, 1.2));
  });
}

function refresh() {
  $('#players').innerHTML = players.map(p => `<span class="chip ${p.connected ? '' : 'off'}" style="border-color:${p.color}">${p.id === leader() ? '👑 ' : p.bot ? '' : '🙂 '}${esc(p.name)}</span>`).join('')
    || '<i>Esperando jugadores…</i>';
  if (screen === 'lobby') lobbyCrowd();
  if (screen !== 'playing') players.forEach(sendHome);
}

function show(name) {
  screen = name;
  $('#lobby').classList.toggle('hidden', name !== 'lobby');
  $('#menu').classList.toggle('hidden', name !== 'menu');
  $('#results').classList.toggle('hidden', name !== 'results');
  $('#back').classList.toggle('hidden', name === 'lobby');
  if (name !== 'playing') { intro = false; $('#how').classList.add('hidden'); }
  if (name !== 'playing') { $('#hud').innerHTML = ''; $('#banner').classList.add('hidden'); $('#sketch').classList.add('hidden'); }
  if (name === 'lobby' || name === 'menu') { audio.ambience(false); if (!silenced()) audio.music('lobby'); }
  refresh();
}

function goLobby() {
  stopMatch();
  players = players.filter(p => p.connected || p.bot);
  lobbyScene();
  show('lobby');
}
function stopMatch() {
  match?.dispose();
  match = null;
}

const results = { view: null };
let bannerTimer;
const env = {
  stage,
  sendView: (id, view) => {
    const p = players.find(p => p.id === id);
    if (p && !p.bot) room.send(id, { view: intro ? waitView(id) : view });
  },
  buzz: id => room.send(id, { buzz: true }),
  hud: html => {
    const hud = $('#hud');
    const words = () => [...hud.querySelectorAll('.panel .big')].map(e => e.textContent.replace(/\d+/g, '')).join('|');
    const before = words();
    hud.innerHTML = html;
    if (words() !== before) hud.querySelectorAll('.panel .big').forEach(e => e.classList.add('slide'));
  },
  banner: (text, seconds) => {
    const b = $('#banner');
    b.textContent = text;
    b.classList.remove('hidden', 'pop');
    void b.offsetWidth;
    b.classList.add('pop');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => b.classList.add('hidden'), seconds * 1000);
  },
  sound: name => {
    audio.sfx(name);
    react(name);
    shake = Math.max(shake, SHAKE[name] ?? 0);
    if (name === 'win' || name === 'goal') confetti();
  },
  sketch: (() => {
    const canvas = $('#sketch'), g = canvas.getContext('2d');
    return {
      show() { canvas.classList.remove('hidden'); },
      hide() { canvas.classList.add('hidden'); },
      clear() { g.clearRect(0, 0, canvas.width, canvas.height); },
      stroke(points, color, width) {
        g.strokeStyle = g.fillStyle = color; g.lineWidth = width * 1.6; g.lineCap = g.lineJoin = 'round';
        g.beginPath();
        points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * canvas.width, y * canvas.height));
        if (points.length === 1) { g.arc(points[0][0] * canvas.width, points[0][1] * canvas.height, width, 0, 7); g.fill(); } else g.stroke();
      },
    };
  })(),
  onEnd: result => finish(result),
};

// Before a game: the instructions stay up until every person holding a phone has pressed "¡Vamos!".
const ready = new Set();
const silenced = () => $('#mute').textContent === '🔇';
const players_in = () => humans().filter(p => p.connected && match?.views.has(p.id));
const waitView = id => {
  const info = GAMES.find(g => g.id === gameId);
  return { k: 'howto', game: gameId, title: `${info.icon} ${info.name}`, ready: ready.has(id) };
};
function confirmReady(id) {
  if (!intro || !match?.views.has(id)) return;
  ready.add(id);
  audio.sfx('pop');
  match.resend(id);
  checkReady();
}
function checkReady() {
  if (!intro || !match) return;
  const waiting = players_in();
  $('#who').innerHTML = waiting.map(p => `<span class="chip ${ready.has(p.id) ? 'ok' : ''}" style="border-color:${p.color}">${ready.has(p.id) ? '✅' : '⏳'} ${esc(p.name)}</span>`).join('');
  if (waiting.length && waiting.every(p => ready.has(p.id))) endIntro();
}
function endIntro() {
  intro = false;
  $('#how').classList.add('hidden');
  if (match) for (const p of humans()) match.resend(p.id);
}
// with nobody on a phone, the TV has the button
function showHow(info) {
  const alone = !players_in().length;
  $('#how').innerHTML = `<div class="big">${info.icon} ${info.name}</div>${stepsHTML(info.id)}<div id="who"></div>` + (alone
    ? `<button class="primary locked" data-act="go" disabled style="--lock:${LOCK_MS}ms">¡Vamos!</button>`
    : '<p>Pulsad <b>¡Vamos!</b> en el móvil</p>');
  $('#how').classList.remove('hidden');
  if (alone) { const go = $('#how button'); setTimeout(() => go.disabled = false, LOCK_MS); }
  checkReady();
}

async function startGame(id) {
  const info = GAMES.find(g => g.id === id);
  if (!info) return;
  stopMatch();
  show('playing');
  env.banner('Preparando…', 30);
  const game = await loadGame(id);
  if (screen !== 'playing') return;
  // make sure there are enough players, and no more than the game allows
  players = players.filter(p => !p.auto);     // stand-ins added for the previous game leave
  while (players.filter(p => p.connected || p.bot).length < info.min) addBot(true);
  const active = players.filter(p => p.connected || p.bot);
  const seats = [...active.filter(p => !p.bot), ...active.filter(p => p.bot)].slice(0, info.max);
  for (const p of active) if (!seats.includes(p) && !p.bot) room.send(p.id, { view: { k: 'msg', title: info.name, text: 'Esta vez miras desde el sofá.' } });
  stage.clear();
  $('#banner').classList.add('hidden');
  if (!silenced()) audio.music(info.mood ?? 'game');
  gameId = id;
  ready.clear();
  intro = !params.has('fast') || params.has('how');
  match = createMatch(game, seats, env);
  dress(id);
  audio.ambience(true);
  setTimeout(() => react('bell'), 600);
  flyIn();
  if (intro) showHow(info);
  else $('#how').classList.add('hidden');
  for (const p of humans()) room.send(p.id, { me: { color: p.color, name: p.name, leader: p.id === leader() } });
}

function finish({ winners, scores, title }) {
  const seats = match?.views ? [...match.views.keys()] : [];
  const ranking = players.filter(p => seats.includes(p.id) || p.id in scores).sort((a, b) => (winners.includes(b.id) - winners.includes(a.id)) || (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
  const names = players.filter(p => winners.includes(p.id)).map(p => p.name);
  const headline = title || (names.length ? `¡Gana ${names.join(' y ')}!` : '¡Empate!');
  audio.sfx(winners.length ? 'win' : 'bell');
  react(winners.length ? 'win' : 'fall');
  match = null;
  screen = 'results';
  results.view = { k: 'results', title: headline };
  setTimeout(() => {
    if (screen !== 'results') return;
    stage.clear();
    stage.floor('#f3d9a4', 30);
    dress('results');
    if (winners.length) scenery.react('big');
    ranking.slice(0, 8).forEach((p, i) => {
      const won = winners.includes(p.id);
      const x = (i - (Math.min(ranking.length, 8) - 1) / 2) * 1.9;
      const block = new THREE.Mesh(new THREE.CylinderGeometry(.8, .85, won ? .9 : .3, 24), new THREE.MeshStandardMaterial({ color: p.color }));
      block.position.set(x, won ? .45 : .15, 0);
      stage.add(block);
      stage.actor(p).place(x, won ? .9 : .3, 0).play(won ? 'Cheer' : winners.length ? 'Sit_Floor_Idle' : 'Idle');
    });
    stage.camera([0, 4, Math.max(10, ranking.length * 2.2)], [0, .8, 0], true);
    flyIn();
    if (winners.length) confetti(160);
    $('#results').innerHTML = `<div class="big">${esc(headline)}</div><ol>${ranking.map(p => `<li class="chip" style="border-color:${p.color}">${esc(p.name)}${p.id in scores ? ` · ${scores[p.id]}` : ''}</li>`).join('')}</ol>
      <button class="primary" data-act="again">🔁 Otra</button> <button data-act="menu">🎮 Otro juego</button> <button data-act="lobby">🏠 Sala</button>`;
    $('#sketch').classList.add('hidden');
    $('#hud').innerHTML = '';
    $('#banner').classList.add('hidden');
    $('#results').classList.remove('hidden');
    for (const p of humans()) {
      room.send(p.id, { result: winners.includes(p.id) ? 'win' : 'lose' });
      sendHome(p);
    }
  }, params.has('fast') ? 200 : 2500);
}

function addBot(quiet) {
  if (players.length >= 8) return;
  const n = ++botCount;
  players.push({ id: `bot${n}${Math.random().toString(36).slice(2, 5)}`, name: ['Pepa', 'Lolo', 'Curro', 'Tina', 'Rufo', 'Nina', 'Paco'][(n - 1) % 7] + ' 🤖', look: randomLook(), color: freeColor(), bot: true, auto: !!quiet, connected: true });
  if (!quiet) { audio.sfx('pop'); refresh(); }
}

function action(act, arg, from) {
  if (act === 'bot' && screen !== 'playing') addBot();
  else if (act === 'unbot' && screen !== 'playing') { const i = players.findLastIndex(p => p.bot); if (i >= 0) players.splice(i, 1); refresh(); }
  else if (act === 'menu') { stopMatch(); if (screen !== 'menu') { lobbyScene(); lobbyActors = new Map(); } show('menu'); }
  else if (act === 'lobby' || (act === 'back' && screen !== 'playing')) goLobby();
  else if (act === 'back') { stopMatch(); lobbyScene(); show('menu'); }
  else if (act === 'play') startGame(arg);
  else if (act === 'again' && gameId) startGame(gameId);
  else if (act === 'go') { if (intro) endIntro(); }
  else if (act === 'wave') lobbyActors.get(from)?.play('Cheer', true, 1.5);
}

// pointing at a button and pressing: the leader picks, everyone else just waves
const cursors = createCursors($('#cursors'), (id, target) => {
  const act = target?.dataset.act;
  if (act && id === leader() && act !== 'full' && act !== 'mute') { audio.sfx('tap'); action(act, target.dataset.arg, id); }
  else { audio.sfx('pop'); action('wave', null, id); }
});

// ---------- DOM ----------
const gameButton = (g, i) => `<button style="--i:${i}" data-act="play" data-arg="${g.id}"><i>${g.icon}</i><b>${g.name}</b><small>${g.blurb}</small></button>`;
let tile = 0;
$('#games').innerHTML = GROUPS.map(([name, ids]) => `<section><h3>${name}</h3><div>${ids.map(id => gameButton(GAMES.find(g => g.id === id), tile++)).join('')}</div></section>`).join('');
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  audio.unlock();
  audio.sfx('tap');
  const act = b.dataset.act;
  if (act === 'full') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  else if (act === 'mute') { b.textContent = b.textContent === '🔊' ? '🔇' : '🔊'; audio.music(silenced() ? 'off' : screen === 'playing' ? GAMES.find(g => g.id === gameId).mood ?? 'game' : 'lobby'); }
  else action(act, b.dataset.arg);
  b.blur();
});
$('#splash').addEventListener('click', () => {
  audio.unlock();
  audio.music('lobby');
  document.documentElement.requestFullscreen?.().catch(() => {});
  $('#splash').remove();
});
if (params.has('fast')) $('#splash').remove();

const qr = qrcode(0, 'M');
qr.addData(joinUrl);
qr.make();
$('#qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
$('#url').textContent = new URL('p.html', location.href).href.replace(/^https?:\/\//, '');
$('#code').textContent = code;

goLobby();
preload().catch(e => console.warn('models', e));
for (let i = 0; i < +(params.get('bots') ?? 0); i++) addBot();

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, .05);
  last = now;
  step(dt);
  renderer.render(scene, camera);
}
function step(dt) {
  if (!intro) match?.tick(dt);
  cursors.update(dt, screen !== 'playing');
  stage.update(dt);
  scenery?.update(dt);
  if (document.body.dataset.sky !== stage.sky) document.body.style.background = stage.sky === '#b2def4' ? '' : (document.body.dataset.sky = stage.sky);
  if (stage.sky === '#b2def4') document.body.dataset.sky = stage.sky;
  clock += dt;
  flight = Math.max(0, flight - dt);
  if (screen === 'lobby' && (nextEmote -= dt) <= 0) {
    nextEmote = 2.5 + Math.random() * 3;
    const crowd = [...lobbyActors.values()].filter(a => !a.target);
    crowd[Math.random() * crowd.length | 0]?.play(['Cheer', 'Interact', 'Jump_Idle'][Math.random() * 3 | 0], true, 1.2);
  }
  const k = stage.snap ? 1 : 1 - Math.exp(-dt * (flight ? 1.8 : 3.5));
  stage.snap = false;
  eye.lerp(stage.eye, k);
  look.lerp(stage.look, k);
  camera.position.copy(eye);
  // the camera is always gently alive, and jolts on big hits
  const sway = screen === 'playing' ? .28 : .9;
  camera.position.x += Math.sin(clock * .31) * sway + (Math.random() - .5) * shake;
  camera.position.y += Math.sin(clock * .47) * sway * .4 + (Math.random() - .5) * shake;
  shake = shake < .01 ? 0 : shake * Math.exp(-dt * 6);
  camera.lookAt(look);
  stage.billboard(camera);
}
renderer.setAnimationLoop(frame);

// handles for testing from the console
window.sofa = { action, players: () => players, match: () => match, screen: () => screen, stage,
  advance(seconds) { for (let t = 0; t < seconds; t += .05) step(.05); renderer.render(scene, camera); } };
