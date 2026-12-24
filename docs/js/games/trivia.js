// Trampillas: walk to your answer; wrong floors open and you fall into the void.
import { box, label, THREE } from '../stage.js';
import { buildQuestions } from '../rules/questions.js';
import { esc, nameTag } from './common.js';

const COLORS = ['#ef6f6c', '#4f8fe0', '#f2b63c', '#4fb286'];
const LETTERS = ['A', 'B', 'C', 'D'];
const LIVES = 3, MAX = 12, TIME = 20;

export default {
  create(ctx) {
    const all = buildQuestions(ctx.rng, ctx.options.spanish ? 'es' : 'en');
    const byCat = {};
    for (const q of ctx.shuffle(all)) (byCat[q.cat] ??= []).push(q);
    const cats = Object.keys(byCat);
    const players = ctx.players.map((p, i) => ({ p, id: p.id, lives: LIVES, score: 0, i }));
    let number = 0, q, options, picks, phase, left, timer, lastCat;
    ctx.stage.sky = '#2b2350';
    const doors = [], texts = [];
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 4.1;
      const hinge = new THREE.Group();
      hinge.position.set(x - 1.9, 0, 0);
      hinge.add(box(3.8, .3, 4.4, COLORS[i], 1.9, -.15, 0));
      ctx.stage.add(hinge);
      doors.push(hinge);
      const l = label(LETTERS[i], { size: 1, color: '#fff', bg: COLORS[i], width: 1 });
      l.position.set(x, .9, 2.4);
      texts.push(ctx.stage.add(l));
      ctx.stage.add(box(.25, 8, .25, '#1b1636', x - 2.05, -4.1, -2.3), box(.25, 8, .25, '#1b1636', x - 2.05, -4.1, 2.3));
    }
    ctx.stage.add(box(17, .3, 2.6, '#cfc6ea', 0, -.15, -3.7));
    players.forEach(s => {
      s.actor = ctx.stage.actor(s.p, .85);
      s.home = [(s.i - (players.length - 1) / 2) * 1.7, -3.7];
      s.actor.place(s.home[0], 0, s.home[1]);
      nameTag(ctx, s.actor);
      s.fall = 0;
    });
    ctx.stage.camera([0, 11, 15.5], [0, -2.6, -.6], true);
    const alive = () => players.filter(s => s.lives > 0);

    function hud(extra = '') {
      const tops = players.map(s => `<span class="pill" style="border-color:${s.p.color};opacity:${s.lives ? 1 : .4}">${esc(s.p.name)} ${'❤️'.repeat(s.lives) || '💀'} ${s.score}</span>`).join('');
      ctx.hud(`<div class="bar" style="white-space:normal;flex-wrap:wrap;justify-content:center;width:80%">${tops}</div>
        <div class="panel low" style="width:80%"><div>${esc(q.cat)} · Pregunta ${number}${phase === 'ask' ? ` · ⏱ ${Math.ceil(left)}` : ''}</div><div class="big">${esc(q.q)}</div>
        <div class="answers">${options.map((o, i) => `<div style="background:${COLORS[i]};opacity:${phase === 'show' && o !== q.a ? .25 : 1}">${LETTERS[i]} · ${esc(o)}</div>`).join('')}</div>${extra}</div>`);
    }

    function ask() {
      if (!alive().length || number >= MAX || (players.length > 1 && alive().length === 1 && number >= 5)) return finish();
      number++;
      const cat = ctx.pick(cats.filter(c => c !== lastCat && byCat[c].length));
      lastCat = cat;
      q = byCat[cat].pop();
      options = ctx.shuffle([q.a, ...q.wrong]);
      picks = {};
      phase = 'ask';
      left = TIME;
      doors.forEach(d => d.rotation.z = 0);
      texts.forEach((t, i) => t.visible = i < options.length);
      players.forEach(s => {
        if (!s.lives) return;
        s.fall = 0;
        s.actor.idle = 'Idle';
        s.actor.group.position.set(s.home[0], 0, s.home[1]);
        s.actor.group.visible = true;
        s.actor.play('Idle').face(s.home[0], 10);
      });
      hud();
      players.forEach(s => ctx.view(s.id, s.lives ? { k: 'buttons', stay: true, title: q.q, two: true,
        options: options.map((o, i) => ({ id: String(i), label: `${LETTERS[i]} · ${o}`, color: COLORS[i] })),
        bot: rng => ({ a: String(rng() < .55 ? options.indexOf(q.a) : Math.floor(rng() * options.length)) }), botDelay: 2 + ctx.rng() * 6 }
        : { k: 'msg', title: '💀 Has caído', text: 'Anima a los demás.' }));
      timer = ctx.wait(TIME, reveal);
    }

    function walk(s, choice) {
      const slot = alive().indexOf(s);
      s.actor.walkTo((choice - 1.5) * 4.1 + (slot % 3 - 1) * .9, -.3 + Math.floor(slot / 3) * 1.1, 6, () => s.actor.face(s.actor.group.position.x, 10));
      ctx.sound('tap');
    }

    function reveal() {
      if (phase !== 'ask') return;
      ctx.cancel(timer);
      phase = 'drum';
      // whoever did not choose stays on the platform nearest to them, which is a gamble
      for (const s of alive()) if (picks[s.id] === undefined) { picks[s.id] = Math.max(0, Math.min(options.length - 1, Math.round(s.home[0] / 4.1 + 1.5))); walk(s, picks[s.id]); }
      players.forEach(s => s.lives && ctx.view(s.id, { k: 'msg', title: '🥁', text: 'Mira la tele…' }));
      hud();
      timer = ctx.wait(2.5, open);
    }

    function open() {
      phase = 'show';
      const right = options.indexOf(q.a);
      const fallen = alive().filter(s => picks[s.id] !== right);
      for (const s of alive()) {
        if (picks[s.id] === right) { s.score += 100; s.actor.play('Cheer'); }
        else { s.lives--; s.fall = .01; s.actor.play('Jump_Idle'); }
        ctx.view(s.id, { k: 'msg', title: picks[s.id] === right ? '¡Correcto! +100' : '¡Aaaaah! 🕳️', text: `Era: ${q.a}` });
        if (picks[s.id] !== right) ctx.buzz(s.id);
      }
      ctx.sound(fallen.length ? 'fall' : 'good');
      hud();
      ctx.wait(4.5, ask);
    }

    function finish() {
      const top = Math.max(...players.map(s => s.score + s.lives * 50));
      ctx.end({ winners: players.filter(s => s.score + s.lives * 50 === top && top > 0).map(s => s.id), scores: Object.fromEntries(players.map(s => [s.id, s.score])) });
    }

    ask();
    return {
      input(id, msg) {
        const s = players.find(s => s.id === id), choice = Number(msg.a);
        if (phase !== 'ask' || !s?.lives || !options[choice] || picks[id] !== undefined) return;
        picks[id] = choice;
        walk(s, choice);
        ctx.view(id, { k: 'msg', title: `Has elegido ${LETTERS[choice]}`, text: options[choice] });
        if (alive().every(a => picks[a.id] !== undefined)) { ctx.cancel(timer); timer = ctx.wait(2, reveal); }
      },
      tick(dt) {
        if (phase === 'ask') {
          const before = Math.ceil(left);
          left = Math.max(0, left - dt);
          if (Math.ceil(left) !== before) { hud(); if (left < 5) ctx.sound('tick'); }
        }
        if (phase !== 'show') return;
        const right = options.indexOf(q.a);
        doors.forEach((d, i) => { if (i < options.length && i !== right) d.rotation.z = Math.max(-1.6, d.rotation.z - dt * 6); });
        for (const s of players) if (s.fall) {
          s.fall += dt;
          s.actor.group.position.y -= s.fall * s.fall * 14 * dt;
          s.actor.group.rotation.y += dt * 4;
          if (s.actor.group.position.y < -14) s.actor.group.visible = false;
        }
      },
    };
  },
};
