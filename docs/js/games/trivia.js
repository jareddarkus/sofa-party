// Trampillas: walk to your answer; wrong floors open and you fall into the void.
import { box, cyl, ball, label, THREE } from '../stage.js';
import { buildQuestions } from '../rules/questions.js';
import { esc, nameTag } from './common.js';

const COLORS = ['#ef6f6c', '#4f8fe0', '#f2b63c', '#4fb286'];
const LETTERS = ['A', 'B', 'C', 'D'];
const LIVES = 3, MAX = 12, TIME = 20;
const POOL = -7;             // the water, far below the platforms

export default {
  create(ctx) {
    const all = buildQuestions(ctx.rng, ctx.options.spanish ? 'es' : 'en');
    const byCat = {};
    for (const q of ctx.shuffle(all)) (byCat[q.cat] ??= []).push(q);
    const cats = Object.keys(byCat);
    const players = ctx.players.map((p, i) => ({ p, id: p.id, lives: LIVES, score: 0, i }));
    let number = 0, q, options, picks, phase, left, timer, lastCat;
    ctx.stage.sky = '#2b2350';
    ctx.stage.ground = POOL;
    const drops = [];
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
    }
    // tall striped legs standing in the water, and a rail round each end
    for (const x of [-8.35, -4.1, 0, 4.1, 8.35]) for (const z of [-4.8, -2.3, 2.3]) {
      ctx.stage.add(cyl(.2, .26, -POOL + .4, '#e9e4f7', x, POOL / 2 - .35, z, 12));
      for (const y of [-2, -4.4]) ctx.stage.add(cyl(.27, .27, .5, '#8d7bd6', x, y, z, 12));
    }
    for (const z of [-2.3, 2.3]) ctx.stage.add(box(17, .35, .3, '#8d7bd6', 0, -.45, z));
    ctx.stage.add(box(17, .3, 2.6, '#cfc6ea', 0, -.15, -3.7));
    players.forEach(s => {
      s.actor = ctx.stage.actor(s.p, .85);
      s.home = [(s.i - (players.length - 1) / 2) * 1.7, -3.7];
      s.actor.place(s.home[0], 0, s.home[1]);
      nameTag(ctx, s.actor);
      s.fall = 0;
    });
    ctx.stage.camera([0, 7.5, 18], [0, -2.6, -.6], true);
    const alive = () => players.filter(s => s.lives > 0);

    function hud(extra = '') {
      const rows = players.map(s => `<p style="opacity:${s.lives ? 1 : .45}"><i style="background:${s.p.color}"></i><b>${esc(s.p.name)}</b><em>${'♥'.repeat(s.lives) || '💀'}</em><span>${s.score}</span></p>`).join('');
      // once the doors open the question gets out of the way, so the fall can be seen
      const panel = phase === 'show'
        ? `<div class="panel low"><div class="big">✔ ${LETTERS[options.indexOf(q.a)]} · ${esc(q.a)}</div></div>`
        : `<div class="panel low" style="width:80%"><div>${esc(q.cat)} · Pregunta ${number}${phase === 'ask' ? ` · ⏱ ${Math.ceil(left)}` : ''}</div><div class="big">${esc(q.q)}</div>
        <div class="answers">${options.map((o, i) => `<div style="background:${COLORS[i]}">${LETTERS[i]} · ${esc(o)}</div>`).join('')}</div>${extra}</div>`;
      ctx.hud(`<div class="tally">${rows}</div>${panel}`);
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

    function splash(x, z) {
      ctx.sound('pop');
      for (let i = 0; i < 26; i++) {
        const d = ctx.stage.add(ball(.08 + ctx.rng() * .14, i % 3 ? '#8fe0f0' : '#ffffff', x, POOL + .2, z));
        const a = ctx.rng() * 6.28, out = 1 + ctx.rng() * 3;
        drops.push({ d, vx: Math.cos(a) * out, vy: 4 + ctx.rng() * 7, vz: Math.sin(a) * out });
      }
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
        for (let i = drops.length - 1; i >= 0; i--) {
          const k = drops[i];
          k.vy -= 16 * dt;
          k.d.position.x += k.vx * dt; k.d.position.y += k.vy * dt; k.d.position.z += k.vz * dt;
          if (k.d.position.y < POOL) { k.d.removeFromParent(); drops.splice(i, 1); }
        }
        if (phase === 'ask') {
          const before = Math.ceil(left);
          left = Math.max(0, left - dt);
          if (Math.ceil(left) !== before) { hud(); if (left < 5) ctx.sound('tick'); }
        }
        if (phase !== 'show') return;
        const right = options.indexOf(q.a);
        doors.forEach((d, i) => { if (i < options.length && i !== right) d.rotation.z = Math.max(-1.6, d.rotation.z - dt * 6); });
        for (const s of players) if (s.fall) {
          const p = s.actor.group.position, was = p.y;
          s.fall += dt;
          if (p.y > POOL) { p.y -= Math.min(16, s.fall * 14) * dt; s.actor.group.rotation.y += dt * 4; }
          else p.y -= 1.5 * dt;                                    // sinking slowly
          if (was > POOL && p.y <= POOL) splash(p.x, p.z);
          if (p.y < POOL - 2) s.actor.group.visible = false;
        }
      },
    };
  },
};
