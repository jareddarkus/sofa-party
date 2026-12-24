// Bichos: a turn-based battle between original monsters. Choose one, then outlast the others.
import { cyl, ball, box, mesh, THREE } from '../stage.js';
import { esc, nameTag } from './common.js';

export const TYPES = { fuego: '🔥', agua: '💧', planta: '🌿', rayo: '⚡', roca: '🪨', viento: '🌪️' };
// each type is strong against two others
const STRONG = { fuego: ['planta', 'viento'], agua: ['fuego', 'roca'], planta: ['agua', 'roca'], rayo: ['agua', 'viento'], roca: ['fuego', 'rayo'], viento: ['planta', 'rayo'] };
export const effect = (move, target) => STRONG[move].includes(target) ? 1.5 : STRONG[target].includes(move) ? .7 : 1;

export const BICHOS = [
  { id: 'brasito', name: 'Brasito', type: 'fuego', hp: 105, speed: 7, color: '#f2784b', belly: '#ffd9a0', shape: 'horns', moves: ['Chispazo', 'Llamarada'] },
  { id: 'burbujo', name: 'Burbujo', type: 'agua', hp: 120, speed: 4, color: '#59a8e8', belly: '#d8f0ff', shape: 'fins', moves: ['Salpicar', 'Ola gigante'] },
  { id: 'brotillo', name: 'Brotillo', type: 'planta', hp: 115, speed: 5, color: '#79c25c', belly: '#e6f7c8', shape: 'leaf', moves: ['Hojazo', 'Enredadera'] },
  { id: 'voltin', name: 'Voltín', type: 'rayo', hp: 95, speed: 9, color: '#f7d154', belly: '#fff3bd', shape: 'ears', moves: ['Calambre', 'Rayo gordo'] },
  { id: 'pedrolo', name: 'Pedrolo', type: 'roca', hp: 135, speed: 2, color: '#a08f7c', belly: '#d9cdbd', shape: 'rocks', moves: ['Cabezazo', 'Alud'] },
  { id: 'pluf', name: 'Pluf', type: 'viento', hp: 100, speed: 8, color: '#c9b8f2', belly: '#f4efff', shape: 'wings', moves: ['Soplido', 'Torbellino'] },
];

function model(b) {
  const g = new THREE.Group();
  const body = ball(.9, b.color, 0, .95, 0); body.scale.set(1, 1.05, .92); g.add(body);
  const belly = ball(.62, b.belly, 0, .78, .38); belly.scale.set(1, 1, .72); g.add(belly);
  for (const x of [-.3, .3]) g.add(ball(.19, '#ffffff', x, 1.35, .72), ball(.1, '#2b2030', x, 1.35, .89), ball(.03, '#ffffff', x + .04, 1.39, .98), ball(.14, b.color, x * 1.4, .12, .35), ball(.2, b.color, x * 3, .8, .15));
  g.add(box(.3, .05, .05, '#2b2030', 0, 1.04, .9));
  const cone = (r, h, c, x, y, z, rz = 0) => { const m = mesh(new THREE.ConeGeometry(r, h, 10), c, x, y, z); m.rotation.z = rz; g.add(m); };
  if (b.shape === 'horns') { cone(.18, .55, '#fff0d0', -.45, 1.9, 0, .4); cone(.18, .55, '#fff0d0', .45, 1.9, 0, -.4); cone(.25, .8, '#ffb347', 0, 2.1, -.1); }
  if (b.shape === 'fins') { cone(.3, .7, '#8fd0ff', 0, 2.05, 0); cone(.2, .6, '#8fd0ff', -1, 1.1, 0, 1.5); cone(.2, .6, '#8fd0ff', 1, 1.1, 0, -1.5); }
  if (b.shape === 'leaf') { g.add(cyl(.05, .05, .5, '#4f8a3a', 0, 2.1, 0)); for (const s of [-1, 1]) { const l = ball(.35, '#5fb04a', s * .3, 2.35, 0); l.scale.set(1.2, .35, .7); l.rotation.z = s * .4; g.add(l); } }
  if (b.shape === 'ears') { cone(.2, 1.1, b.color, -.5, 2.1, 0, .35); cone(.2, 1.1, b.color, .5, 2.1, 0, -.35); cone(.1, .3, '#3a3a44', -.69, 2.62, 0, .35); cone(.1, .3, '#3a3a44', .69, 2.62, 0, -.35); }
  if (b.shape === 'rocks') for (const [x, y, z, r] of [[-.6, 1.65, -.1, .38], [.1, 1.95, -.15, .45], [.65, 1.55, -.1, .32]]) g.add(mesh(new THREE.DodecahedronGeometry(r), '#857464', x, y, z));
  if (b.shape === 'wings') for (const s of [-1, 1]) { const w = ball(.6, '#ffffff', s * 1.15, 1.35, -.3); w.scale.set(1, .55, .2); w.rotation.z = s * .5; g.add(w); g.add(ball(.28, '#ffffff', s * .25, 1.95, 0)); }
  return g;
}

export default {
  create(ctx) {
    ctx.stage.floor('#8fc7a0', 50);
    ctx.stage.add(cyl(7.5, 7.8, .2, '#d9c49a', 0, 0, 0, 48));
    ctx.stage.camera([0, 7, 14], [0, 1.2, 0], true);
    const n = ctx.players.length;
    const fighters = ctx.players.map((p, i) => {
      const a = i / n * Math.PI * 2 + (n === 2 ? 0 : Math.PI / 4);
      const x = Math.cos(a) * 4.6, z = Math.sin(a) * 2.8;
      const trainer = ctx.stage.actor(p, .8);
      trainer.place(x * 1.6, 0, z * 1.6).face(0, 0);
      nameTag(ctx, trainer);
      return { p, id: p.id, x, z, trainer, bicho: null, hp: 0, guard: false, stun: false, anim: 0, hurt: 0, choice: null };
    });
    let turn = -1, order = [], timer, round = 0, done = false;
    const log = [];
    const alive = () => fighters.filter(f => f.hp > 0);

    function hud() {
      const cards = fighters.map(f => f.bicho ? `<div class="pill" style="border-color:${f.p.color};opacity:${f.hp > 0 ? 1 : .4}">${TYPES[f.bicho.type]} ${f.bicho.name} <small>(${esc(f.p.name)})</small>
        <div style="height:.45em;background:#ddd;border-radius:9px"><div style="height:100%;border-radius:9px;width:${Math.max(0, f.hp / f.bicho.hp * 100)}%;background:${f.hp / f.bicho.hp > .4 ? '#4fb286' : '#ef6f6c'}"></div></div></div>` : '').join('');
      ctx.hud(`<div class="bar" style="flex-wrap:wrap;justify-content:center;white-space:normal;width:90%">${cards}</div>${log.length ? `<div class="panel low big">${log.slice(-2).map(esc).join('<br>')}</div>` : ''}`);
    }

    function choose() {
      log.push('Elegid vuestro bicho');
      hud();
      fighters.forEach(f => ctx.view(f.id, { k: 'buttons', title: 'Elige tu bicho', two: true, options: BICHOS.map(b => ({ id: b.id, label: `${TYPES[b.type]} ${b.name}`, color: b.color })) }));
      timer = ctx.wait(30, () => fighters.forEach(f => f.bicho || pickBicho(f, ctx.pick(BICHOS))));
    }
    function pickBicho(f, bicho) {
      f.bicho = bicho;
      f.hp = bicho.hp;
      f.model = ctx.stage.add(model(bicho));
      f.model.position.set(f.x, .1, f.z);
      f.model.rotation.y = Math.atan2(-f.x, -f.z + 3);
      f.trainer.play('Throw', true, 1);
      ctx.sound('pop');
      ctx.view(f.id, { k: 'msg', title: `¡${bicho.name}!`, text: `Tipo ${bicho.type} ${TYPES[bicho.type]}` });
      log.push(`${f.p.name} saca a ${bicho.name}`);
      hud();
      if (fighters.every(o => o.bicho)) { ctx.cancel(timer); ctx.wait(1.5, newRound); }
    }

    function newRound() {
      round++;
      order = alive().sort((a, b) => b.bicho.speed + ctx.rng() * 3 - a.bicho.speed - ctx.rng() * 3);
      turn = -1;
      next();
    }
    function next() {
      if (done) return;
      if (alive().length <= 1 || round > 25) return finish();
      turn++;
      if (turn >= order.length) return newRound();
      const f = order[turn];
      if (f.hp <= 0) return next();
      if (f.stun) { f.stun = false; log.push(`${f.bicho.name} está aturdido`); hud(); return void ctx.wait(1.5, next); }
      f.guard = false;
      f.choice = null;
      menu(f);
      ctx.buzz(f.id);
      timer = ctx.wait(30, () => act(f, 0, randomFoe(f)));
    }
    const randomFoe = f => ctx.pick(alive().filter(o => o !== f));

    function menu(f) {
      const foes = alive().filter(o => o !== f);
      fighters.forEach(o => ctx.view(o.id, o !== f ? { k: 'msg', title: `Turno de ${f.bicho.name}`, text: o.hp > 0 ? `Tu ${o.bicho.name}: ${o.hp}/${o.bicho.hp}` : 'Tu bicho está KO' } : {
        k: 'buttons', title: `${f.bicho.name} · ${f.hp}/${f.bicho.hp}`, text: '¿Qué hace?', options: [
          { id: '0', label: `${TYPES[f.bicho.type]} ${f.bicho.moves[0]} (seguro)`, color: '#4f8fe0' },
          { id: '1', label: `💥 ${f.bicho.moves[1]} (fuerte, puede fallar)`, color: '#ef6f6c' },
          { id: '2', label: '🛡️ Protegerse y curar', color: '#4fb286' },
        ],
        bot: rng => ({ a: f.hp < f.bicho.hp * .35 && rng() < .4 ? '2' : rng() < .5 ? '1' : '0' }),
      }));
      if (foes.length === 1) f.only = foes[0];
    }
    function targetMenu(f) {
      const foes = alive().filter(o => o !== f);
      const best = [...foes].sort((a, b) => effect(f.bicho.type, b.bicho.type) - effect(f.bicho.type, a.bicho.type) || a.hp - b.hp)[0];
      ctx.view(f.id, { k: 'buttons', title: '¿A quién?', options: foes.map(o => ({ id: o.id, label: `${TYPES[o.bicho.type]} ${o.bicho.name} (${o.hp})`, color: o.p.color })), bot: rng => ({ a: rng() < .7 ? best.id : ctx.pick(foes).id }) });
    }

    function act(f, move, target) {
      ctx.cancel(timer);
      f.choice = null;
      ctx.view(f.id, { k: 'msg', title: '¡Allá va!' });
      if (move === 2) {
        f.guard = true;
        const heal = Math.min(f.bicho.hp - f.hp, 14);
        f.hp += heal;
        log.push(`${f.bicho.name} se protege (+${heal})`);
        ctx.sound('good');
      } else {
        const strong = move === 1, name = f.bicho.moves[move];
        f.anim = .6;
        f.to = [target.x, target.z];
        if (ctx.rng() > (strong ? .7 : .95)) { log.push(`${f.bicho.name} usa ${name}… ¡y falla!`); ctx.sound('swish'); }
        else {
          const k = effect(f.bicho.type, target.bicho.type), crit = ctx.rng() < .1;
          const damage = Math.round((strong ? 34 : 21) * k * (crit ? 1.5 : 1) * (.85 + ctx.rng() * .3) * (target.guard ? .4 : 1));
          target.hp = Math.max(0, target.hp - damage);
          target.hurt = .7;
          if (strong && ctx.rng() < .12 && target.hp > 0) target.stun = true;
          log.push(`${f.bicho.name} usa ${name}: -${damage}${k > 1 ? ' ¡Muy eficaz!' : k < 1 ? ' Poco eficaz' : ''}${crit ? ' ¡Crítico!' : ''}`);
          ctx.sound('hit');
          ctx.buzz(target.id);
          if (!target.hp) { log.push(`${target.bicho.name} cae KO`); target.trainer.play('Sit_Floor_Idle'); ctx.sound('fall'); }
        }
      }
      hud();
      ctx.wait(2.2, next);
    }

    function finish() {
      done = true;
      const ranking = [...fighters].sort((a, b) => b.hp / b.bicho.hp - a.hp / a.bicho.hp);
      const winner = ranking[0];
      winner.trainer.play('Cheer');
      log.push(`¡${winner.bicho.name} gana!`);
      hud();
      ctx.wait(3.5, () => ctx.end({ winners: [winner.id], scores: Object.fromEntries(fighters.map(f => [f.id, Math.max(0, f.hp)])) }));
    }

    choose();
    return {
      input(id, msg) {
        const f = fighters.find(f => f.id === id);
        if (!f || msg.a === undefined) return;
        if (!f.bicho) { const b = BICHOS.find(b => b.id === msg.a); if (b) pickBicho(f, b); return; }
        if (done || order[turn] !== f || f.hp <= 0) return;
        if (f.choice === null) {
          if (!['0', '1', '2'].includes(msg.a)) return;
          const move = +msg.a, foes = alive().filter(o => o !== f);
          if (move === 2) return act(f, 2);
          if (foes.length === 1) return act(f, move, foes[0]);
          f.choice = move;
          targetMenu(f);
        } else {
          const target = alive().find(o => o.id === msg.a && o !== f);
          if (target) act(f, f.choice, target);
        }
      },
      tick(dt) {
        for (const f of fighters) if (f.model) {
          const m = f.model;
          if (f.hp <= 0 && !f.hurt) { m.scale.multiplyScalar(Math.max(0, 1 - dt * 2)); continue; }
          let x = f.x, z = f.z, y = .1 + Math.abs(Math.sin(ctx.time * 2.4 + f.x)) * .12;
          if (f.anim > 0) { f.anim = Math.max(0, f.anim - dt); const k = Math.sin((1 - f.anim / .6) * Math.PI) * .7; x += (f.to[0] - f.x) * k; z += (f.to[1] - f.z) * k; y += k; }
          if (f.hurt > 0) { f.hurt = Math.max(0, f.hurt - dt); x += Math.sin(f.hurt * 60) * .15; }
          m.position.set(x, y, z);
          const squash = 1 + Math.sin(ctx.time * 4.8 + f.z) * .025;
          if (f.hp > 0) m.scale.set(1 / squash, squash, 1 / squash).multiplyScalar(f.guard ? .85 : 1);
        }
      },
    };
  },
};
