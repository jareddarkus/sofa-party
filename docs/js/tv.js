// The TV: owns the room, the 3D screen, the menu and the running game.
import { fillLogos } from './logo.js';
import { mark, meter } from './version.js';
import { Stage, THREE } from './stage.js';
import { createAvatar, randomLook, preset, PEOPLE, jobs as people } from './avatar.js';
import { settled } from './props.js';
import { useTabler, watchIcons } from './icons.js';
import { run, progress, finish as loaded } from './loading.js';
import { stepsHTML, LOCK_MS } from './howto.js';
import { createCursors } from './cursors.js';
import { createMatch } from './engine.js';
import { hostRoom } from './net.js';
import { PLAYER_COLORS } from './config.js';
import { GAMES, loadGame, GROUPS } from './games/index.js';
import * as audio from './audio.js';
import { settings, change } from './settings.js';
audio.levels(settings.music, settings.sfx);
import { tr, setSpanish, translate, watch } from './i18n.js';
setSpanish(settings.spanish);
import { createScenery } from './scenery.js';
import { depthOfField } from './dof.js';
import { dressFloors } from './textures.js';
import qrcode from '../vendor/qrcode.mjs';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

fillLogos();
mark();
meter();

// ---------- 3D ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;                    // the kind that can be blurred
// three.js softens shadows with five samples turned differently on every pixel, which shows up as dots.
// Sixteen samples that stay put give a plain smooth gradient.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  /float phi = interleavedGradientNoise[^;]*;\s*shadow = \([\s\S]*?\) \* 0\.2;/,
  'shadow = 0.0;\n for ( int i = 0; i < 16; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 16, 0.0 ) * radius, shadowCoord.z ) );\n shadow /= 16.0;');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, .1, 300);
renderer.toneMapping = THREE.NeutralToneMapping;
// amber light from the sun and sky, violet bounce from below: shadows come out purple
const hemi = new THREE.HemisphereLight(0xfff0d6, 0x8267c9, 1.15);
const violet = new THREE.AmbientLight(0x7c62d6, .28);
const rim = new THREE.DirectionalLight(0xbda8ff, .9);
rim.position.set(-9, 7, -10);
const sun = new THREE.DirectionalLight(0xffd39a, 3.1);
scene.add(hemi, violet, rim);
sun.castShadow = true;
sun.shadow.mapSize.set(3072, 3072);
Object.assign(sun.shadow.camera, { near: 1, far: 90 });
sun.shadow.bias = -.0004;
sun.shadow.normalBias = .05;
sun.shadow.radius = 2.2;                                            // soft edges
scene.add(sun, sun.target);
// the shadows go wherever the camera looks, so every corner of every set has them
function aim(x, y, z, reach) {
  const half = Math.ceil(reach / 4) * 4, texel = half * 2 / sun.shadow.mapSize.x;
  const snap = v => Math.round(v / texel) * texel;                 // whole texels, so edges do not shimmer
  sun.target.position.set(snap(x), y, snap(z));
  sun.position.set(snap(x) + 10, y + 17, snap(z) + 11);
  const c = sun.shadow.camera;
  if (c.right === half) return;
  Object.assign(c, { left: -half, right: half, top: half, bottom: -half });
  c.updateProjectionMatrix();
}
// a soft studio round everything: warm above, violet below, so surfaces are not one flat plastic colour
{
  const room = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 dir; void main(){ dir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 dir; void main(){
      vec3 c = mix(vec3(.34, .25, .55), vec3(1., .84, .68), smoothstep(-.35, .15, dir.y));
      c = mix(c, vec3(.55, .72, 1.), smoothstep(.15, .9, dir.y));
      c += vec3(2.6, 1.9, 1.1) * pow(max(dot(dir, normalize(vec3(.5, .7, .55))), 0.), 24.);
      gl_FragColor = vec4(c, 1.); }`,
  })));
  scene.environment = pmrem.fromScene(room).texture;
  pmrem.dispose();
}
// night time: four coloured stage lights cross over the middle
const spots = [[-13, '#ffd7a0'], [-5, '#9fc4ff'], [5, '#ffa8d8'], [13, '#ffd7a0']].map(([x, colour]) => {
  const light = new THREE.SpotLight(colour, 0, 0, .4, .65, 0);
  light.position.set(x, 13, x * x > 100 ? 7 : -7);
  light.target.position.set(x * .38, 0, x * x > 100 ? 2 : -1);
  scene.add(light, light.target);
  return light;
});
const dof = depthOfField(renderer);
const stage = new Stage(look => createAvatar(look));
scene.add(stage.root);
scene.fog = new THREE.Fog(0xffe3bd, 45, 150);

let scenery = null, dressed = 'lobby';
// the stadium round whatever set is on stage now
function dress(name) {
  if (scenery) {
    scene.remove(scenery.root);
    scenery.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });    // free the old stadium
  }
  dressed = name;
  scenery = createScenery(name, stage, settings.night);
  scene.add(scenery.root);
  dressFloors(scenery.root, stage.root);
  const night = scenery.night;
  hemi.intensity = night ? .4 : 1.15;
  violet.intensity = night ? .3 : .28;
  sun.intensity = night ? .45 : 3.1;
  scene.environmentIntensity = night ? .15 : .42;
  for (const light of spots) light.intensity = night && name !== 'planes' && name !== 'karts' ? 2.1 : 0;
  if (night && name === 'karts') { hemi.intensity = 1; sun.intensity = .8; }
  sun.color.set(night ? 0xaebcff : 0xffd39a);
  scene.fog.color.set(scenery.colors.low);
  [scene.fog.near, scene.fog.far] = scenery.fog ?? [45, 150];
  camera.far = scenery.fog ? 700 : 300;
  camera.updateProjectionMatrix();
  renderer.toneMappingExposure = night ? 1.15 : 1;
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
// no two people at the party look the same: a person's choice wins over a bot's
const headsOf = list => new Set(list.map(p => p.look?.id));
const freeLook = (list = players) => preset(PEOPLE.find(id => !headsOf(list).has(id)) ?? PEOPLE[0]);
function assign(player, want) {
  const others = players.filter(p => p !== player && !p.bot), taken = headsOf(others);
  player.look = want && PEOPLE.includes(want) && !taken.has(want) ? preset(want) : freeLook(players.filter(p => p !== player && p.look));
  for (const bot of players) if (bot.bot && bot !== player && bot.look?.id === player.look.id) bot.look = freeLook();
}
const meOf = p => ({ color: p.color, name: p.name, leader: p.id === leader(), spanish: settings.spanish, tabler: settings.tabler,
  who: p.look?.id, taken: humans().filter(q => q !== p).map(q => q.look?.id) });
const tellEveryone = () => { for (const p of humans()) room.send(p.id, { me: meOf(p) }); };
const freeColor = () => PLAYER_COLORS.find(c => !players.some(p => p.color === c)) ?? '#888';

const room = hostRoom(code, key, {
  onJoin: id => room.send(id, { hi: true }),
  onLeave: id => {
    const p = players.find(p => p.id === id);
    if (!p) return;
    p.connected = false;
    match?.input(id, { stick: [0, 0] });      // nobody keeps running after their phone drops
    match?.input(id, { press: 'drift', down: false });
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
      // a seat left empty (a phone that came back as somebody new) is given up before anyone is turned away
      if (players.length >= 8) {
        const ghost = players.findIndex(p => !p.connected && !match?.views.has(p.id));
        const spare = ghost >= 0 ? ghost : screen === 'playing' ? -1 : players.findLastIndex(p => p.bot);
        if (spare >= 0) players.splice(spare, 1);
      }
      if (humans().length >= 8) return room.send(id, { full: true });
      player = { id, color: freeColor(), bot: false };
      players.push(player);
      audio.sfx('join');
    }
    Object.assign(player, { name: String(h.name || 'Jugador').slice(0, 14), connected: true });
    assign(player, h.look?.id ?? player.look?.id);
    tellEveryone();
    if (match) {
      if (match.views.has(id)) match.resend(id);
      else room.send(id, { view: { k: 'msg', title: '¡Ya casi!', text: 'Entras en la siguiente partida.' } });
    } else refresh();
    return;
  }
  if (!player) return room.send(id, { hi: true });
  if (!msg.g && !msg.p && msg.act !== 'ready') {      // hammering buttons does nothing extra
    if (performance.now() - (player.tapped ?? 0) < 300) return;
    player.tapped = performance.now();
  }
  if (msg.g) { if (!intro) match?.input(id, msg.g); }
  else if (msg.p) cursors.move(player, msg.p[0], msg.p[1]);
  else if (msg.press) cursors.press(id);
  else if (msg.act === 'ready') confirmReady(id);
  else if (msg.act && (id === leader() || msg.act === 'wave')) action(msg.act, msg.arg, id);
}

// ---------- screens ----------
function phoneView() {
  if (screen === 'results') return results.view;
  return { k: 'home', screen, games: GAMES.filter(g => shown(g.id)).map(({ id, name, icon }) => ({ id, name, icon })) };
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
  stage.camera([0, 5.4, 15], [-2.2, 1, 0], true);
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
    } else if (actor.avatar && actor.shown !== p.look.id) actor.avatar.set(p.look);
    actor.shown = p.look.id;                  // what is on screen, since p.look changes under the same player
    actor.player = p;
    // two staggered rows beside the panel: all eight fit, even on a squarish screen
    const x = -2.3 + (i % 4) * 1.8 + (i < 4 ? 0 : .9), z = i < 4 ? 1.5 : -1.5;
    if (Math.hypot(actor.group.position.x - x, actor.group.position.z - z) > .05) actor.walkTo(x, z, 3.2, () => actor.face(x * .4, 14).play('Cheer', true, 1.2));
  });
}

function refresh() {
  drawSeries();
  $('#players').innerHTML = Array.from({ length: 8 }, (_, i) => {
    const p = players[i];
    return p ? `<span class="seat ${p.connected ? '' : 'off'}" style="--c:${p.color}"><em>${i + 1}</em>${esc(p.name)}</span>` : `<span class="seat empty"><em>${i + 1}</em></span>`;
  }).join('');
  if (screen === 'lobby' && !demo) lobbyCrowd();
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
  if (name === 'lobby' || name === 'menu') { audio.ambience(false); audio.music('lobby'); }
  refresh();
}

// behind the title: just the stadium. No game is fetched until somebody picks one.
let demo = null;
function startDemo() {
  if (!$('#splash')) return;
  document.body.classList.add('demo');
  demo = { tick() {}, dispose() {} };
}
function endDemo() {
  if (!demo) return;
  demo.dispose();
  demo = null;
  document.body.classList.remove('demo');
  goLobby();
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
  audio.hush();
}

const results = { view: null };
let podium = [];
let bannerTimer;
const env = {
  stage,
  options: settings,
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
    translate(hud);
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
  speak: (text, lang) => audio.speak(text, lang),
  sound: name => {
    audio.sfx(name);
    react(name);
    shake = Math.max(shake, SHAKE[name] ?? 0);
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

// ---------- a match is four games; points from each add up ----------
const GAMES_PER_MATCH = 4, PLACE = [10, 7, 5, 3, 2, 1, 1, 1];
let series = { played: 0, totals: {} };
const newSeries = () => { series = { played: 0, totals: {} }; drawSeries(); };
const standings = () => players.filter(p => p.id in series.totals).sort((a, b) => series.totals[b.id] - series.totals[a.id]);
const chips = () => standings().map(p => `<span class="chip" style="border-color:${p.color}">${esc(p.name)} · ${series.totals[p.id]}</span>`).join('');
function drawSeries() {
  const n = Math.min(series.played + 1, GAMES_PER_MATCH);
  const done = series.played % GAMES_PER_MATCH;
  $('#series').innerHTML = `<b>Partida: juego ${series.played >= GAMES_PER_MATCH ? 1 : n} de ${GAMES_PER_MATCH}</b><span class="steps-dots">${Array.from({ length: GAMES_PER_MATCH }, (_, i) => `<i class="${i < done ? 'full' : ''}"></i>`).join('')}</span>`;
}
// everyone scores by how many finished ahead of them in this game
function award(ranking, winners, scores, order) {
  const value = p => winners.includes(p.id) ? Infinity : order ? -order.indexOf(p.id) : scores[p.id] ?? -Infinity;
  const gained = {};
  for (const p of ranking) series.totals[p.id] = (series.totals[p.id] ?? 0) + (gained[p.id] = PLACE[Math.min(7, ranking.filter(o => value(o) > value(p)).length)]);
  series.played++;
  return gained;
}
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

let starts = 0;
async function startGame(id) {
  const info = GAMES.find(g => g.id === id);
  if (!info) return;
  stopMatch();
  if (series.played >= GAMES_PER_MATCH) newSeries();
  show('playing');
  env.banner('Preparando…', 30);
  const turn = ++starts;
  const game = await loadGame(id);
  if (screen !== 'playing' || turn !== starts) return;      // two quick taps start one game
  stopMatch();
  // make sure there are enough players, and no more than the game allows
  players = players.filter(p => !p.auto || series.played > 0);     // stand-ins added for the previous game leave
  while (players.filter(p => p.connected || p.bot).length < info.min) addBot(true);
  const active = players.filter(p => p.connected || p.bot);
  const seats = [...active.filter(p => !p.bot), ...active.filter(p => p.bot)].slice(0, info.max);
  for (const p of active) if (!seats.includes(p) && !p.bot) room.send(p.id, { view: { k: 'msg', title: info.name, text: 'Esta vez miras desde el sofá.' } });
  stage.clear();
  $('#banner').classList.add('hidden');
  audio.music(info.mood ?? 'game');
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
  tellEveryone();
}

function finish({ winners, scores, title, ranking: order }) {
  const seats = match?.views ? [...match.views.keys()] : [];
  const ranking = players.filter(p => seats.includes(p.id) || p.id in scores).sort((a, b) => (winners.includes(b.id) - winners.includes(a.id)) || (scores[b.id] ?? 0) - (scores[a.id] ?? 0));
  const names = players.filter(p => winners.includes(p.id)).map(p => p.name);
  const headline = title || (names.length ? `¡Gana ${names.join(' y ')}!` : '¡Empate!');
  if (order) ranking.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const gained = award(ranking, winners, scores, order);
  const last = series.played >= GAMES_PER_MATCH;
  const table = standings(), best = table.filter(p => series.totals[p.id] === series.totals[table[0]?.id]);
  const summary = last ? `¡${best.map(p => p.name).join(' y ')} gana la partida!` : `Partida: ${series.played} de ${GAMES_PER_MATCH} juegos`;
  audio.sfx(winners.length ? 'win' : 'bell');
  react(winners.length ? 'win' : 'fall');
  match = null;
  screen = 'results';
  results.view = { k: 'results', title: headline, text: summary, last };
  setTimeout(() => {
    if (screen !== 'results') return;
    stage.clear();
    stage.floor('#f3d9a4', 30);
    dress('results');
    podium = [];
    if (winners.length) scenery.react('big');
    ranking.slice(0, 8).forEach((p, i) => {
      const won = winners.includes(p.id);
      const x = (i - (Math.min(ranking.length, 8) - 1) / 2) * 1.9;
      const block = new THREE.Mesh(new THREE.CylinderGeometry(.8, .85, won ? .9 : .3, 24), new THREE.MeshStandardMaterial({ color: p.color }));
      block.position.set(x, won ? .45 : .15, 0);
      stage.add(block);
      const actor = stage.actor(p).place(x, won ? .9 : .3, 0).play(won ? 'Cheer' : 'Idle');
      actor.symbol = won ? 'Cheer' : winners.length ? 'Sit_Floor_Idle' : null;
      if (!won && actor.symbol) stage.fx.emote(actor, actor.symbol);
      const two = ['surprised', 'sad', 'angry'].sort(() => Math.random() - .5).slice(0, 2);
      actor.moods = won ? ['happy'] : winners.length ? two : null;
      actor.moodAt = 0; actor.mood = 0;
      podium.push(actor);
    });
    const far = Math.max(11.5, ranking.length * 2.8), aside = far * .14;
    stage.camera([aside, 3.6, far], [aside, .9, 0], true);
    flyIn();
    if (last) confetti(160);                        // only when the whole match is over
    $('#results').innerHTML = `<div class="big">${esc(headline)}</div><p class="sub">${esc(summary)}</p>
      <table>${table.map((p, i) => `<tr><td>${i + 1}</td><td><span style="background:${p.color}"></span>${esc(p.name)}</td><td class="gain">${p.id in gained ? `+${gained[p.id]}` : ''}</td><td>${series.totals[p.id]}</td></tr>`).join('')}</table>
      ${last ? '<button class="primary" data-act="newmatch">Partida nueva</button>' : '<button class="primary" data-act="menu">Siguiente juego</button><button data-act="again">Repetir juego</button>'}<button data-act="lobby">Sala</button>`;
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
  players.push({ id: `bot${n}${Math.random().toString(36).slice(2, 5)}`, name: ['Pepa', 'Lolo', 'Curro', 'Tina', 'Rufo', 'Nina', 'Paco'][(n - 1) % 7] + ' 🤖', look: freeLook(), color: freeColor(), bot: true, auto: !!quiet, connected: true });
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
  else if (act === 'settings') { const panel = $('#settings'); drawSettings(); panel.classList.toggle('hidden'); $('#shade').classList.toggle('hidden', panel.classList.contains('hidden')); }
  else if (act === 'set') setting(arg);
  else if (act === 'tab') { tab = +arg; drawMenu(); }
  else if (act === 'newmatch') { newSeries(); $('#settings').classList.add('hidden'); $('#shade').classList.add('hidden'); if (screen === 'results') action('menu'); }
  else if (act === 'wave') lobbyActors.get(from)?.play('Cheer', true, 1.5);
}

// pointing at a button and pressing: the leader picks, everyone else just waves
// where on the table a pointer lands
const ray = new THREE.Raycaster(), table = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.1), hit = new THREE.Vector3(), screenPoint = new THREE.Vector2();
function onTable(c) {
  ray.setFromCamera(screenPoint.set(c.x * 2 - 1, 1 - c.y * 2), camera);
  return ray.ray.intersectPlane(table, hit) ? { x: hit.x, z: hit.z } : null;
}
const cursors = createCursors($('#cursors'), (id, target, c) => {
  if (screen === 'playing' && !target) {
    const at = !intro && onTable(c);
    if (at) match?.point(id, at, true);
    return;
  }
  const act = target?.dataset.act;
  if (act && id === leader() && act !== 'full') { audio.sfx('tap'); action(act, target.dataset.arg, id); }
  else { audio.sfx('pop'); action('wave', null, id); }
});

// ---------- DOM ----------
const shown = id => id !== 'creatures' || settings.creatures;
const gameButton = (g, i) => `<button style="--i:${i}" data-act="play" data-arg="${g.id}"><span class="shot" style="background-image:url(assets/how/${g.id}.jpg)"></span><b>${g.name}</b></button>`;
let tab = 0;
// one category at a time, so nothing is crowded
function drawMenu() {
  const groups = GROUPS.map(([name, ids]) => [name, ids.filter(shown)]).filter(g => g[1].length);
  tab = Math.min(tab, groups.length - 1);
  $('#tabs').innerHTML = groups.map(([name], i) => `<button data-act="tab" data-arg="${i}" aria-pressed="${i === tab}">${name.replace(/^[^\p{L}]+/u, '')}</button>`).join('');
  $('#games').innerHTML = groups[tab][1].map((id, i) => gameButton(GAMES.find(g => g.id === id), i)).join('');
}
drawMenu();

// ---------- settings ----------
const volumeRow = (key, name) => `<div class="row"><b>${name}</b><span><button data-act="set" data-arg="${key}:-1">−</button><i>${'▮'.repeat(settings[key])}${'▯'.repeat(10 - settings[key])}</i><button data-act="set" data-arg="${key}:1">+</button></span></div>`;
const choiceRow = (key, name, off, on) => `<div class="row"><b>${name}</b><span><button data-act="set" data-arg="${key}:0" aria-pressed="${!settings[key]}">${off}</button><button data-act="set" data-arg="${key}:1" aria-pressed="${settings[key]}">${on}</button></span></div>`;
const songName = song => song ? song.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ') : 'Variada';
const songRow = () => `<div class="row"><b>Canción</b><span><button data-act="set" data-arg="song:-1">◀</button><i class="song">${songName(settings.song)}</i><button data-act="set" data-arg="song:1">▶</button></span></div>`;
function drawSettings() {
  $('#settings').innerHTML = `<div class="big">Ajustes</div>${volumeRow('music', 'Música')}${volumeRow('sfx', 'Efectos')}
    ${songRow()}
    ${choiceRow('tabler', 'Iconos', 'Emojis', 'Tabler')}
    ${choiceRow('spanish', 'Idioma', 'English', 'Español')}
    ${choiceRow('night', 'Modo noche', 'Día', 'Noche')}
    ${choiceRow('chess3d', 'Ajedrez', 'Fichas redondas', 'Piezas 3D')}${choiceRow('creatures', 'Bichos', 'Oculto', 'Visible')}
    <button data-act="full">Pantalla completa</button> <button data-act="newmatch">Empezar partida nueva</button> <button class="primary" data-act="settings">Cerrar</button>`;
}
function setting(arg) {
  const [key, v] = arg.split(':');
  const songs = audio.SONGS;
  if (key === 'song') change(key, songs[(songs.indexOf(settings.song) + +v + songs.length) % songs.length]);
  else change(key, typeof settings[key] === 'number' ? Math.max(0, Math.min(10, settings[key] + +v)) : v === '1');
  audio.choose(settings.song);
  if (key === 'tabler') {
    useTabler(settings.tabler);
    tellEveryone();
  }
  audio.levels(settings.music, settings.sfx);
  audio.sfx('pop');
  if (key === 'spanish') return location.reload();           // the whole page starts over in the new language
  if (key === 'night') dress(dressed);
  drawMenu();
  drawSettings();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  audio.unlock();
  audio.sfx('tap');
  const act = b.dataset.act;
  if (act === 'full') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  else action(act, b.dataset.arg);
  b.blur();
});
$('#splash').addEventListener('click', () => {
  audio.unlock();
  audio.music('lobby');
  document.documentElement.requestFullscreen?.().catch(() => {});
  $('#splash').remove();
  endDemo();
});
if (params.has('fast')) $('#splash').remove();

const qr = qrcode(0, 'M');
qr.addData(joinUrl);
qr.make();
$('#qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 0 });
$('#url').textContent = new URL('p.html', location.href).href.replace(/^https?:\/\//, '');
$('#code').textContent = code;

goLobby();
watch();
watchIcons();
useTabler(settings.tabler);
audio.choose(settings.song);
// only what the first screen shows: the characters and the stadium. Each game fetches its own things when it is played.
async function boot() {
  await run(people(), 0, .7, 4);
  await run([settled], .7, .85, 1);
  await run([startDemo, () => renderer.compileAsync(scene, camera), () => new Promise(r => setTimeout(r, 600))], .85, 1, 1);
  loaded();
}
if (params.has('fast')) { loaded(); startDemo(); }
else boot().catch(e => { console.warn(e); loaded(); });
for (let i = 0; i < +(params.get('bots') ?? 0); i++) addBot();

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, .05);
  last = now;
  step(dt);
  draw3d();
}
const windowCamera = new THREE.PerspectiveCamera(62, 1, .3, 700);
// reaction symbols go on top of the finished picture, always sharp
function symbols(view) {
  renderer.autoClear = false;
  renderer.render(stage.fx.top, view);
  renderer.autoClear = true;
}
function draw3d() {
  const wanted = lens();
  if (screen !== 'playing' || !stage.split) {
    dof(scene, camera, wanted);
    return symbols(camera);
  }
  const size = renderer.getSize(new THREE.Vector2());
  renderer.setScissorTest(true);
  stage.split.forEach(view => {
    const [x, y, w, h] = view.rect;
    const box = [Math.round(x * size.x), Math.round((1 - y - h) * size.y), Math.round(w * size.x) - 2, Math.round(h * size.y) - 2];
    renderer.setViewport(...box);
    renderer.setScissor(...box);
    windowCamera.aspect = box[2] / box[3];
    windowCamera.fov = windowCamera.aspect > 2.4 ? 48 : 62;
    windowCamera.updateProjectionMatrix();
    windowCamera.position.set(...view.eye);
    windowCamera.lookAt(...view.look);
    scenery?.update(0, windowCamera);
    stage.billboard(windowCamera);
    for (const o of stage.root.children) if (o.userData.isTag) {
      o.quaternion.copy(windowCamera.quaternion);
      o.scale.setScalar(Math.max(.25, Math.min(1.4, windowCamera.position.distanceTo(o.position) / 22)));     // never huge up close
    }
    if (view.hide) view.hide.visible = false;
    aim(view.look[0], view.look[1], view.look[2], 28);
    dof(scene, windowCamera, { strength: 0, focus: 10, range: 10 }, box.slice(2));
    symbols(windowCamera);
    if (view.hide) view.hide.visible = true;
  });
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, size.x, size.y);
}
// how much to blur, and where to focus, for what is on screen now
const focusAt = new THREE.Vector3();
function lens() {
  document.body.classList.toggle('playing-game', screen === 'playing');
  const focus = camera.position.distanceTo(focusAt.copy(look));
  if (screen === 'menu' || intro) return { strength: 1, focus: 1, range: 0 };       // cards in front: all of the set goes soft
  if (screen === 'results') return { strength: 1, focus, range: 2.2 };
  if (screen === 'lobby') return { strength: demo ? 0 : .8, focus, range: 3 };
  if (gameId === 'planes') return { strength: .3, focus, range: focus * .8 };
  return { strength: .55, focus, range: focus * .26 };
}
function step(dt) {
  if (!intro) match?.tick(dt);
  demo?.tick(dt);
  const pointing = screen === 'playing' && !intro ? match?.pointer : null;
  cursors.update(dt, screen !== 'playing' || !!pointing, pointing);
  if (pointing) { const c = cursors.at(pointing), at = c && onTable(c); if (at) match.point(pointing, at, false); }
  stage.update(dt);
  scenery?.update(dt, camera);
  if (document.body.dataset.sky !== stage.sky) document.body.style.background = stage.sky === '#b2def4' ? '' : (document.body.dataset.sky = stage.sky);
  if (stage.sky === '#b2def4') document.body.dataset.sky = stage.sky;
  clock += dt;
  flight = Math.max(0, flight - dt);
  if (screen === 'lobby' && (nextEmote -= dt) <= 0) {
    nextEmote = 2.5 + Math.random() * 3;
    const crowd = [...lobbyActors.values()].filter(a => !a.target);
    crowd[Math.random() * crowd.length | 0]?.play(['Cheer', 'Interact', 'Jump_Idle'][Math.random() * 3 | 0], true, 1.2);
  }
  if (screen === 'results') for (const a of podium) {
    if (!a.moods || (a.moodAt -= dt) > 0) continue;
    a.moodAt = 1.6 + Math.random() * 1.4;
    a.feel(a.moods[a.mood++ % a.moods.length], 30);
  }
  if (screen === 'results' && podium.length && (nextEmote -= dt) <= 0) {
    nextEmote = .7 + Math.random() * .9;                       // now and then somebody celebrates or sulks
    const actor = podium[Math.random() * podium.length | 0];
    if (actor.symbol) stage.fx.emote(actor, actor.symbol);
  }
  const k = stage.snap ? 1 : 1 - Math.exp(-dt * (flight ? 1.8 : stage.ease ?? 3.5));
  stage.snap = false;
  eye.lerp(stage.eye, k);
  look.lerp(stage.look, k);
  camera.position.copy(eye);
  // the camera is always gently alive, and jolts on big hits
  const sway = screen === 'playing' ? stage.sway ?? .28 : .9;
  if (screen === 'playing' && stage.sway === 0) shake = 0;
  camera.position.x += Math.sin(clock * .31) * sway + (Math.random() - .5) * shake;
  camera.position.y += Math.sin(clock * .47) * sway * .4 + (Math.random() - .5) * shake;
  shake = shake < .01 ? 0 : shake * Math.exp(-dt * 6);
  camera.lookAt(look);
  aim(look.x, look.y, look.z, Math.min(34, Math.max(14, camera.position.distanceTo(look) * .8)));
  stage.billboard(camera);
}
renderer.setAnimationLoop(frame);

// handles for testing from the console
window.sofa = { action, look: () => randomLook(), players: () => players, match: () => match, screen: () => screen, stage,
  advance(seconds) { for (let t = 0; t < seconds; t += .05) step(.05); draw3d(); } };
