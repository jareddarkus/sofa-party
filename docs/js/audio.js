// All sound is synthesised: short effects and a gentle looping tune.
let ac, master, musicGain, musicTimer, mood = 'lobby';
export function unlock() {
  ac ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state === 'suspended') ac.resume();
  if (!master) {
    master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
    musicGain = ac.createGain(); musicGain.gain.value = .12; musicGain.connect(master);
  }
}
function tone(freq, { at = 0, dur = .15, type = 'sine', vol = .3, to = null, out = master } = {}) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + .01);
  g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + .02);
}
function noise({ at = 0, dur = .2, vol = .3, freq = 1000 } = {}) {
  const t = ac.currentTime + at, len = Math.floor(ac.sampleRate * dur), buffer = ac.createBuffer(1, len, ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buffer; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
  src.connect(f).connect(g).connect(master); src.start(t);
}
const SFX = {
  join: () => [523, 659, 784].forEach((f, i) => tone(f, { at: i * .08, type: 'triangle' })),
  tap: () => tone(660, { dur: .07, type: 'triangle' }),
  place: () => { tone(320, { dur: .12, type: 'square', vol: .12, to: 200 }); noise({ dur: .08, freq: 2000, vol: .2 }); },
  good: () => [660, 880].forEach((f, i) => tone(f, { at: i * .1, type: 'triangle' })),
  bad: () => tone(220, { dur: .35, type: 'sawtooth', vol: .15, to: 110 }),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, { at: i * .13, dur: .25, type: 'triangle' })),
  hit: () => { noise({ dur: .12, freq: 1500, vol: .6 }); tone(180, { dur: .1, to: 90 }); },
  pop: () => tone(400, { dur: .1, to: 900 }),
  tick: () => tone(1200, { dur: .04, type: 'square', vol: .1 }),
  fall: () => tone(900, { dur: .9, type: 'triangle', to: 90, vol: .25 }),
  swish: () => noise({ dur: .25, freq: 3000, vol: .35 }),
  pins: () => { for (let i = 0; i < 7; i++) noise({ at: i * .03, dur: .12, freq: 800 + Math.random() * 1800, vol: .4 }); },
  goal: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, { at: i * .09, dur: .4, type: 'sawtooth', vol: .12 })); noise({ dur: 1, freq: 900, vol: .25 }); },
  card: () => noise({ dur: .08, freq: 4000, vol: .3 }),
  dice: () => { for (let i = 0; i < 4; i++) noise({ at: i * .06, dur: .05, freq: 2500, vol: .4 }); },
  bell: () => { tone(1568, { dur: .8, vol: .2 }); tone(2093, { dur: .5, vol: .1 }); },
  howl: () => tone(300, { dur: 1.4, type: 'triangle', to: 600, vol: .2 }),
};
export function sfx(name) { if (ac && ac.state === 'running') SFX[name]?.(); }

const TUNES = {
  lobby: { bpm: 96, chords: [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]], lead: [0, 2, 1, 2, 0, 1, 2, -1] },
  game: { bpm: 116, chords: [[220, 262, 330], [175, 220, 262], [262, 330, 392], [196, 247, 294]], lead: [0, -1, 2, 1, -1, 2, 0, -1] },
  calm: { bpm: 72, chords: [[220, 262, 330], [196, 262, 330], [175, 220, 262], [165, 208, 247]], lead: [0, -1, -1, 2, -1, -1, 1, -1] },
};
export function music(name) {
  mood = name;
  if (musicTimer !== undefined) return;
  let step = 0;
  const beat = () => {
    const tune = TUNES[mood] ?? TUNES.lobby;
    if (ac?.state === 'running' && mood !== 'off') {
      const chord = tune.chords[Math.floor(step / 8) % tune.chords.length];
      if (step % 4 === 0) tone(chord[0] / 2, { dur: .5, type: 'triangle', vol: .5, out: musicGain });
      if (step % 2 === 0) chord.forEach(f => tone(f, { dur: .25, vol: .18, out: musicGain }));
      const n = tune.lead[step % 8];
      if (n >= 0) tone(chord[n] * 2, { dur: .22, type: 'triangle', vol: .3, out: musicGain });
    }
    step++;
    musicTimer = setTimeout(beat, 30000 / tune.bpm);
  };
  beat();
}
