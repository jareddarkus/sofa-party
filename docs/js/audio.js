// Soft synthesised effects, recorded crowd reactions and streamed music.
let ac, master, soft, crowdGain, murmur, muted = false;
const samples = {};
export function unlock() {
  ac ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state === 'suspended') ac.resume();
  if (!master) {
    master = ac.createGain(); master.gain.value = .75 * sfxLevel; master.connect(ac.destination);
    soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1900; soft.connect(master);   // nothing shrill
    crowdGain = ac.createGain(); crowdGain.gain.value = .55; crowdGain.connect(master);
    loadSamples();
    if (wanted) music(wanted);
  }
}
function tone(freq, { at = 0, dur = .15, type = 'sine', vol = .3, to = null, out = soft } = {}) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + .02);
  g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02);
}
function noise({ at = 0, dur = .2, vol = .3, freq = 1000 } = {}) {
  const t = ac.currentTime + at, len = Math.floor(ac.sampleRate * dur), buffer = ac.createBuffer(1, len, ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buffer; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
  src.connect(f).connect(g).connect(soft); src.start(t);
}
// every pitch sits low and round
const SFX = {
  join: () => [392, 494, 587].forEach((f, i) => tone(f, { at: i * .08 })),
  tap: () => tone(440, { dur: .08 }),
  place: () => { tone(220, { dur: .14, to: 150 }); noise({ dur: .06, freq: 700, vol: .15 }); },
  good: () => [440, 587].forEach((f, i) => tone(f, { at: i * .1, type: 'triangle', vol: .22 })),
  bad: () => tone(196, { dur: .35, type: 'triangle', vol: .25, to: 130 }),
  win: () => [392, 494, 587, 784, 587, 784].forEach((f, i) => tone(f, { at: i * .13, dur: .28, type: 'triangle', vol: .22 })),
  hit: () => { noise({ dur: .1, freq: 600, vol: .4 }); tone(150, { dur: .12, to: 80 }); },
  pop: () => tone(300, { dur: .1, to: 560 }),
  tick: () => tone(520, { dur: .05, vol: .15 }),
  fall: () => tone(520, { dur: .9, to: 90, vol: .25 }),
  clang: () => { tone(1250, { dur: .18, type: 'square', vol: .12, to: 900 }); tone(2100, { dur: .3, type: 'triangle', vol: .12 }); noise({ dur: .08, freq: 2600, vol: .3 }); },
  swish: () => noise({ dur: .25, freq: 1200, vol: .25 }),
  pins: () => { for (let i = 0; i < 7; i++) noise({ at: i * .03, dur: .12, freq: 400 + Math.random() * 900, vol: .35 }); },
  goal: () => { [330, 392, 494, 659].forEach((f, i) => tone(f, { at: i * .09, dur: .4, type: 'triangle', vol: .2 })); },
  card: () => noise({ dur: .08, freq: 1500, vol: .2 }),
  dice: () => { for (let i = 0; i < 4; i++) noise({ at: i * .06, dur: .05, freq: 900, vol: .3 }); },
  bell: () => { tone(784, { dur: .8, vol: .18 }); tone(1175, { dur: .5, vol: .07 }); },
  howl: () => tone(260, { dur: 1.4, type: 'triangle', to: 480, vol: .18 }),
};
export function sfx(name) { if (ac && ac.state === 'running' && !muted) SFX[name]?.(); }

// volumes from the settings panel, 0 to 10
let musicLevel = .7, sfxLevel = .8;
export function levels(musicSteps, sfxSteps) {
  musicLevel = musicSteps / 10;
  sfxLevel = sfxSteps / 10;
  if (master) master.gain.value = .75 * sfxLevel;
  if (player) { clearInterval(player.fading); player.volume = loud(player.song); }
}

// ---- a voice, for the narrator: the computer's own, at the volume of the effects ----
export function speak(text, lang) {
  const voices = globalThis.speechSynthesis;
  if (!voices) return;
  if (voices.pending) voices.cancel();                                 // never fall far behind the game
  if (muted || !sfxLevel) return;
  const u = new SpeechSynthesisUtterance(text.replace(/[\p{Extended_Pictographic}\uFE0F…]/gu, ' '));
  const fits = voices.getVoices().filter(v => v.lang.replace('_', '-').startsWith(lang.slice(0, 2)));
  u.voice = fits.find(v => /natural|online/i.test(v.name)) ?? fits.find(v => v.lang === lang) ?? fits[0] ?? null;
  u.lang = lang; u.volume = sfxLevel; u.rate = 1; u.pitch = .85;
  voices.speak(u);
}
export const hush = () => globalThis.speechSynthesis?.cancel();

// ---- the audience ----
const CROWD = ['applause', 'applause-light', 'cheer', 'cheer-big', 'ooh', 'aww', 'laugh', 'ambience'];
async function loadSamples() {
  await Promise.all(CROWD.map(async name => {
    try { samples[name] = await ac.decodeAudioData(await (await fetch(`assets/sfx/${name}.mp3`)).arrayBuffer()); } catch { /* the game works without it */ }
  }));
  if (murmurOn) ambience(true);
}
const lastPlayed = {};
export function crowd(name, vol = 1) {
  const buffer = samples[name];
  if (!buffer || muted || ac.state !== 'running' || ac.currentTime - (lastPlayed[name] ?? -9) < 1.2) return;
  lastPlayed[name] = ac.currentTime;
  const src = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime, len = Math.min(buffer.duration, 3.5);
  src.buffer = buffer;
  g.gain.setValueAtTime(vol, t);
  g.gain.setValueAtTime(vol, t + len * .7);
  g.gain.linearRampToValueAtTime(0, t + len);
  src.connect(g).connect(crowdGain); src.start(t); src.stop(t + len);
}
let murmurOn = false;
export function ambience(on) {
  murmurOn = on;
  murmur?.stop(); murmur = null;
  if (!on || muted || !samples.ambience) return;
  murmur = ac.createBufferSource();
  const g = ac.createGain(); g.gain.value = .13;
  murmur.buffer = samples.ambience; murmur.loop = true;
  murmur.connect(g).connect(crowdGain); murmur.start();
}

// ---- music: Kevin MacLeod (incompetech.com), CC BY 4.0 ----
const LISTS = {
  lobby: ['wallpaper', 'lobby-time', 'beachfront-celebration', 'happy-bee'],      // the ones with a proper bass
  game: ['life-of-riley', 'happy-alley', 'cheery-monday', 'beachfront-celebration', 'pinball-spring', 'happy-bee'],
  calm: ['bossa-antigua', 'easy-lemon', 'investigations'],
};
const VOLUME = .4;
// how strong each recording is, so that they all play about as loud as each other
const STRENGTH = { 'local-forecast-elevator': .05, carefree: .062, wallpaper: .259, 'lobby-time': .123, 'life-of-riley': .104, 'happy-alley': .165, 'cheery-monday': .206, 'beachfront-celebration': .263, 'pinball-spring': .191, 'happy-bee': .234, 'bossa-antigua': .065, 'easy-lemon': .136, investigations: .076 };
const loud = song => Math.min(1, VOLUME * musicLevel * Math.min(2.2, .18 / (STRENGTH[song] ?? .18)));
// the song picked for the menu in the settings; empty means a bit of each
export const SONGS = ['', 'wallpaper', 'lobby-time', 'beachfront-celebration', 'happy-bee', 'cheery-monday', 'happy-alley', 'pinball-spring', 'life-of-riley', 'easy-lemon', 'carefree'];
let menuSong = '';
export function choose(song) {
  if (song === menuSong) return;
  menuSong = song;
  if (ac && playing === 'lobby') start('lobby');
}
let wanted = null, playing = null, player = null;
const queue = {};
function nextSong(mood) {
  if (!queue[mood]?.length) queue[mood] = LISTS[mood].map(s => [Math.random(), s]).sort().map(s => s[1]);
  return queue[mood].pop();
}
function fade(el, to, then) {
  clearInterval(el.fading);
  el.fading = setInterval(() => {
    const step = .03, v = el.volume;
    el.volume = Math.abs(to - v) <= step ? to : v + Math.sign(to - v) * step;
    if (el.volume === to) { clearInterval(el.fading); then?.(); }
  }, 60);
}
// let go of a finished song, so its download stops too
function drop(el) { el.pause(); el.removeAttribute('src'); el.load(); }
function start(mood) {
  const old = player;
  if (old) fade(old, 0, () => drop(old));
  player = null;
  playing = mood;
  if (!LISTS[mood] || muted) return;
  const song = mood === 'lobby' && menuSong ? menuSong : nextSong(mood);
  const el = new Audio(`assets/music/${song}.mp3`);
  el.song = song;
  el.volume = 0;
  el.onended = () => { if (player === el) { player = null; start(mood); } };
  el.play().then(() => { if (player === el) fade(el, loud(song)); }).catch(() => { if (player === el) player = null; drop(el); });
  player = el;
}
export function music(name) {
  wanted = name;
  if (name === 'off') { muted = true; ambience(murmurOn); start('off'); return; }
  const wasMuted = muted;
  muted = false;
  if (wasMuted) ambience(murmurOn);
  if (ac && (name !== playing || !player)) start(name);
}
