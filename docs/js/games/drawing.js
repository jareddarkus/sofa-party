import { esc, scoreboard, nameTag } from './common.js';
import { WORDS as PALABRAS } from '../../data/words.js';
import { DRAW } from '../../data/words-en.js';

export const normal = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(un|una|el|la|los|las|a|an|the) /, '').replace(/[^a-z0-9]/g, '');
export function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diag + (a[i - 1] !== b[j - 1]));
      diag = up;
    }
  }
  return row[b.length];
}

const TIME = 75;
export default {
  create(ctx) {
    const players = ctx.players, score = Object.fromEntries(players.map(p => [p.id, 0]));
    const turns = players.length <= 4 ? 2 : 1;
    const order = Array.from({ length: turns }, () => players).flat();
    const words = ctx.shuffle([...new Set(ctx.options.spanish ? PALABRAS : DRAW)]);
    const nextTry = {};
    let index = -1, artist, word, guessed, left, phase, feed, options;
    ctx.stage.floor('#f3d9a4', 40);
    const actors = players.map((p, i) => {
      const a = ctx.stage.actor(p, .9);
      const side = i % 2 ? 1 : -1;
      a.place(side * (7.4 - Math.floor(i / 4) * .6), 0, -1.6 + Math.floor(i / 2) * 1.5, -side * .5);
      nameTag(ctx, a);
      return a;
    });
    ctx.stage.camera([0, 3.4, 13], [0, 1.6, 0], true);
    const actor = id => actors[players.findIndex(p => p.id === id)];

    const mask = () => [...word].map((c, i) => c === ' ' ? '  ' : (left < TIME / 3 && i === 0) || (left < TIME / 6 && i === 2) ? c : '_').join(' ');
    function hud() {
      const top = phase === 'choose' ? `${esc(artist.name)} elige palabra…` : phase === 'draw' ? `${mask()} &nbsp; ⏱ ${Math.ceil(left)}` : `Era: <b>${esc(word)}</b>`;
      ctx.hud(`${scoreboard(players, p => score[p.id])}<div class="bar"><span class="pill">${top}</span></div><div class="panel low">${feed.slice(-4).join('<br>') || `Dibuja ${esc(artist.name)}`}</div>`);
    }
    const guessView = p => ({ k: 'text', title: `¿Qué dibuja ${artist.name}?`, placeholder: 'Escribe tu respuesta', max: 30,
      bot: rng => ({ text: rng() < .2 ? word : ctx.pick(words) }), botEvery: 4, botDelay: 3 + ctx.rng() * 5 });

    function next() {
      index++;
      if (index >= order.length) {
        const top = Math.max(...Object.values(score));
        return ctx.end({ winners: players.filter(p => score[p.id] === top).map(p => p.id), scores: score });
      }
      artist = order[index];
      options = words.splice(0, 3);
      word = '';
      guessed = new Set();
      feed = [];
      phase = 'choose';
      ctx.sketch.hide();
      ctx.sketch.clear();
      hud();
      for (const p of players) ctx.view(p.id, p === artist ? { k: 'buttons', title: 'Te toca dibujar 🎨', text: 'Elige palabra', options: options.map(w => ({ id: w, label: w })) } : { k: 'msg', title: `Dibuja ${artist.name}`, text: 'Prepárate para adivinar.' });
      ctx.buzz(artist.id);
      const mine = index;
      ctx.wait(15, () => { if (index === mine && phase === 'choose') start(options[0]); });
    }
    function start(w) {
      word = w;
      phase = 'draw';
      left = TIME;
      ctx.sketch.show();
      ctx.view(artist.id, { k: 'draw', title: `Dibuja: ${word}`, round: index });
      players.filter(p => p !== artist).forEach(p => ctx.view(p.id, guessView(p)));
      actor(artist.id).play('Interact');
      hud();
    }
    function finish() {
      phase = 'reveal';
      ctx.sketch.hide();
      actor(artist.id).play('Idle');
      players.forEach(p => ctx.view(p.id, { k: 'msg', title: `Era: ${word}`, text: guessed.has(p.id) ? '¡Acertaste! 🎉' : '' }));
      hud();
      ctx.sketch.show();
      ctx.wait(4, next);
    }

    next();
    return {
      input(id, msg) {
        if (phase === 'choose') { if (id === artist.id && options.includes(msg.a)) start(msg.a); return; }
        if (phase !== 'draw') return;
        if (id === artist.id) {
          if (Array.isArray(msg.stroke) && msg.stroke.every(Array.isArray)) ctx.sketch.stroke(msg.stroke.slice(0, 200), String(msg.color), Math.min(40, +msg.w || 8));
          if (msg.clear) ctx.sketch.clear();
          return;
        }
        if (typeof msg.text !== 'string' || guessed.has(id)) return;
        const guess = normal(msg.text), target = normal(word), name = esc(ctx.player(id).name);
        if (!guess) return;
        // one try a second, so nobody wins by firing off every word they know
        if (guess !== target && ctx.time < (nextTry[id] ?? 0)) return;
        nextTry[id] = ctx.time + 1;
        if (guess === target) {
          const points = 40 + Math.round(left / TIME * 60) + (guessed.size ? 0 : 20);
          guessed.add(id);
          score[id] += points;
          score[artist.id] += 25;
          feed.push(`✅ <b>${name}</b> ha acertado (+${points})`);
          ctx.sound('good');
          actor(id).play('Cheer', false, 2);
          ctx.view(id, { k: 'msg', title: '¡Correcto! 🎉', text: `+${points} puntos` });
          hud();
          if (guessed.size === players.length - 1) finish();
        } else {
          feed.push(`<b>${name}</b>: ${esc(msg.text.slice(0, 30))}${distance(guess, target) === 1 ? ' <i>(¡casi!)</i>' : ''}`);
          hud();
        }
      },
      tick(dt) {
        if (phase !== 'draw') return;
        const before = Math.ceil(left);
        left -= dt;
        if (left <= 0) return finish();
        if (Math.ceil(left) !== before) hud();
      },
      dispose() { ctx.sketch.hide(); ctx.sketch.clear(); },
    };
  },
};
