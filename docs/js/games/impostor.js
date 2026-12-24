// El impostor: everyone sees the secret word except one. One clue each, out loud, then vote.
import { cyl, mesh, THREE } from '../stage.js';
import { esc, nameTag, scoreboard } from './common.js';
import * as ES from './words.js';
import * as EN from '../../data/words-en.js';

const ROUNDS = 3;
const used = new Set();       // no repeated words while the TV page stays open

export default {
  create(ctx) {
    const { CATEGORIES, WORDS } = ctx.options.spanish ? ES : EN;
    const n = ctx.players.length;
    const score = Object.fromEntries(ctx.players.map(p => [p.id, 0]));
    const impostors = ctx.shuffle(ctx.players);     // a different impostor each round
    let round = 0, category, word, impostor, waiting = [], votes = {}, after, timer, spot = null;

    ctx.stage.floor('#8d6fc0', 60);
    ctx.stage.add(cyl(5.6, 5.6, .06, '#c9b3ee', 0, .03, 0));
    const marker = ctx.stage.add(mesh(new THREE.TorusGeometry(.85, .09, 8, 40), '#f7d154', 0, .1, 0, { emissive: '#b8860b' }));
    marker.rotation.x = Math.PI / 2;
    marker.visible = false;
    const folk = ctx.players.map((p, i) => {
      const a = i / n * Math.PI * 2 + Math.PI / 2 + Math.PI / n;
      const actor = ctx.stage.actor(p);
      actor.place(Math.cos(a) * 4.4, 0, Math.sin(a) * 3.2).face(0, 0);
      nameTag(ctx, actor);
      return { id: p.id, p, actor };
    });
    const by = id => folk.find(f => f.id === id);
    ctx.stage.camera([0, 7.5, 12], [0, .8, 0], true);

    function say(title, text = '') {
      ctx.hud(`${scoreboard(ctx.players, p => score[p.id])}<div class="panel low"><div class="big">${esc(title)}</div><div>${esc(text)}</div></div>`);
    }
    // the phone always keeps the player's own card
    const card = f => f === impostor
      ? { title: '🕵️ Eres el IMPOSTOR', text: `Disimula. Pista: ${category}.` }
      : { title: word, text: category };

    function ask(who, view, seconds, then) {
      votes = {};
      waiting = who.map(f => f.id);
      after = then;
      folk.forEach(f => ctx.view(f.id, who.includes(f) ? view(f) : { k: 'msg', ...card(f) }));
      ctx.cancel(timer);
      timer = ctx.wait(seconds, resolve);
    }
    function resolve() {
      ctx.cancel(timer);
      waiting = [];
      const then = after;
      after = null;
      then?.(votes);
    }

    function startRound() {
      round++;
      const fresh = WORDS.filter(w => !used.has(w[1]));
      [category, word] = ctx.pick(fresh.length ? fresh : WORDS);
      used.add(word);
      impostor = by(impostors[(round - 1) % n].id);
      folk.forEach(f => f.actor.play('Idle'));
      say(`Ronda ${round} de ${ROUNDS}`, 'Mirad vuestro móvil sin que nadie lo vea');
      ask(folk, f => ({ k: 'buttons', ...card(f), options: [{ id: 'ok', label: '🤫 Visto' }] }), 30, () => clues(ctx.shuffle(folk)));
    }

    // one by one, each says a clue out loud
    function clues(order, i = 0) {
      if (i >= order.length) return vote();
      spot = order[i];
      marker.visible = true;
      marker.position.set(spot.actor.group.position.x, .1, spot.actor.group.position.z);
      spot.actor.play('Interact', true);
      spot.actor.busy = 1.5;
      say(`Habla ${spot.p.name}`, 'Di una sola palabra que tenga que ver');
      ctx.sound('tap');
      ctx.buzz(spot.id);
      ask([spot], f => ({ k: 'buttons', title: `¡Te toca! ${card(f).title}`, text: 'Di tu pista en voz alta.', options: [{ id: 'ok', label: '✔ Ya la he dicho' }], botDelay: 2 }), 40, () => clues(order, i + 1));
    }

    function vote() {
      marker.visible = false;
      say('¿Quién es el impostor?', 'Discutid y votad en el móvil');
      ask(folk, f => ({ k: 'buttons', title: '¿Quién es el impostor?', text: f === impostor ? 'Disimula.' : `La palabra: ${word}`, two: true, options: folk.filter(o => o !== f).map(o => ({ id: o.id, label: o.p.name, color: o.p.color })), botDelay: 2 + ctx.rng() * 3 }), 90, v => {
        const count = {};
        for (const id of Object.values(v)) count[id] = (count[id] ?? 0) + 1;
        const top = Math.max(0, ...Object.values(count));
        const accused = Object.keys(count).filter(id => count[id] === top);
        for (const [voter, target] of Object.entries(v)) if (target === impostor.id && voter !== impostor.id) score[voter] += 50;
        if (accused.length === 1 && accused[0] === impostor.id) lastChance();
        else {
          score[impostor.id] += 200;
          reveal(`¡${impostor.p.name} os ha engañado!`, false);
        }
      });
    }

    // caught: the impostor can still steal the round by naming the word
    function lastChance() {
      impostor.actor.play('Sit_Floor_Idle');
      say(`¡Pillado! Era ${impostor.p.name}`, 'Si adivina la palabra, todavía gana');
      ctx.sound('good');
      const others = ctx.shuffle(CATEGORIES[category].filter(w => w !== word)).slice(0, 5);
      const options = ctx.shuffle([word, ...others]);
      ask([impostor], () => ({ k: 'buttons', title: '¿Cuál era la palabra?', two: true, options: options.map((w, i) => ({ id: String(i), label: w })) }), 30, v => {
        const guessed = options[v[impostor.id]] === word;
        if (guessed) score[impostor.id] += 150;
        else folk.filter(f => f !== impostor).forEach(f => score[f.id] += 100);
        reveal(guessed ? `¡${impostor.p.name} la ha adivinado!` : '¡Gana el pueblo!', !guessed);
      });
    }

    function reveal(title, caught) {
      say(title, `El impostor era ${impostor.p.name} · La palabra: ${word}`);
      folk.forEach(f => {
        f.actor.play((f === impostor) !== caught ? 'Cheer' : 'Sit_Floor_Idle');
        ctx.view(f.id, { k: 'msg', title: word, text: `El impostor era ${impostor.p.name}.` });
      });
      ctx.sound(caught ? 'win' : 'bad');
      ctx.wait(8, () => {
        if (round < ROUNDS) return startRound();
        const best = Math.max(...Object.values(score));
        ctx.end({ winners: ctx.players.filter(p => score[p.id] === best).map(p => p.id), scores: score });
      });
    }

    startRound();
    return {
      input(id, msg) {
        if (!waiting.includes(id) || msg.a === undefined) return;
        votes[id] = msg.a;
        waiting = waiting.filter(x => x !== id);
        ctx.sound('tap');
        if (!waiting.length) return resolve();
        ctx.view(id, { k: 'msg', ...card(by(id)) });
      },
    };
  },
};
