// Noche de lobos: hidden roles. At night the wolves choose, the seer looks and the witch may heal or poison.
import { cyl, mesh, THREE } from '../stage.js';
import { prop } from '../props.js';
import { esc, nameTag } from './common.js';

const ROLES = {
  wolf: ['🐺 Lobo', 'Cada noche elegís una víctima. De día, disimula.'],
  seer: ['🔮 Vidente', 'Cada noche descubres si alguien es lobo.'],
  witch: ['🧪 Bruja', 'Tienes una poción para salvar y otra para envenenar.'],
  villager: ['🧑‍🌾 Aldeano', 'Descubre al lobo hablando y votando.'],
};

export default {
  create(ctx) {
    const n = ctx.players.length;
    const deal = ctx.shuffle(['wolf', 'seer', 'witch', ...(n >= 7 ? ['wolf'] : []), ...Array(n - (n >= 7 ? 4 : 3)).fill('villager')]);
    const folk = ctx.players.map((p, i) => ({ id: p.id, p, role: deal[i], alive: true, notes: [] }));
    const by = id => folk.find(f => f.id === id);
    const alive = role => folk.filter(f => f.alive && (!role || f.role === role));
    let votes = {}, waiting = [], after, timer, night = 0, victim = null, poisoned = null, potions = { heal: true, poison: true }, done = false;

    ctx.stage.floor('#6fae64', 60);
    // a campfire: stones in a ring, crossed logs and three tongues of flame
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; ctx.stage.add(prop(`nature/rock_single_${'ABCDE'[i % 5]}`, { at: [Math.cos(a) * .95, 0, Math.sin(a) * .95], w: .5, ry: a })); }
    for (let i = 0; i < 3; i++) { const log = cyl(.11, .13, 1.3, '#7a4f30', 0, .2, 0, 10); log.rotation.set(0, i * 2.1, 1.35, 'YXZ'); ctx.stage.add(log); }
    const fire = ctx.stage.add(new THREE.Group());
    for (const [r, h, color, x] of [[.42, 1.3, '#ff7a2a', 0], [.28, .95, '#ffb02e', .18], [.2, .7, '#ffe27a', -.14]]) {
      const flame = mesh(new THREE.LatheGeometry([[0, 0], [r, h * .2], [r * .8, h * .45], [0, h]].map(p => new THREE.Vector2(...p)), 10), color, x, .2, x * .6, { emissive: color, transparent: true, opacity: .85 });
      flame.castShadow = false;
      fire.add(flame);
    }
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, x = Math.cos(a) * 11, z = Math.sin(a) * 9 - 1;
      if (z > 4) continue;
      const kind = ['home_A', 'home_B', 'tavern', 'church'][i % 4], colour = i % 2 ? 'red' : 'blue';
      ctx.stage.add(prop(`town/building_${kind}_${colour}`, { at: [x, 0, z], w: 2.3, ry: Math.atan2(-x, -z) }));
    }
    folk.forEach((f, i) => {
      const a = i / n * Math.PI * 2 + Math.PI / 2 + Math.PI / n;
      f.actor = ctx.stage.actor(f.p);
      f.actor.idle = 'Sit_Chair_Idle';
      f.actor.place(Math.cos(a) * 4.4, 0, Math.sin(a) * 3.4).face(0, 0).play('Sit_Chair_Idle');
      const sx = Math.cos(a) * 4.4, sz = Math.sin(a) * 3.4, back = 1 + .5 / Math.hypot(sx, sz);
      ctx.stage.add(cyl(.45, .52, .52, '#9b6b43', sx * back, .26, sz * back));      // a log to sit on
      nameTag(ctx, f.actor);
    });
    ctx.stage.camera([0, 7.5, 12], [0, .8, 0], true);

    function say(title, text = '', dark = false) {
      ctx.stage.sky = dark ? '#1c2447' : '#b2def4';
      ctx.hud(`${dark ? '<div style="position:absolute;inset:0;background:rgba(14,20,55,.55)"></div>' : ''}<div class="panel high"><div class="big">${esc(title)}</div><div>${esc(text)}</div></div>
        <div class="panel low" style="flex-direction:row;flex-wrap:wrap;justify-content:center;width:80%">${folk.map(f => `<span class="pill" style="border-color:${f.p.color};opacity:${f.alive ? 1 : .45}">${f.alive ? '' : '💀 '}${esc(f.p.name)}${f.alive && !done ? '' : ' · ' + ROLES[f.role][0]}</span>`).join(' ')}</div>`);
    }

    const idle = f => ({ k: 'msg', title: f.alive ? ROLES[f.role][0] : '💀 Estás muerto', text: f.alive ? [ROLES[f.role][1], ...f.notes].join(' ') : 'Mira y calla.' });
    const rest = () => folk.forEach(f => ctx.view(f.id, idle(f)));

    // ask some players to choose; continue when everyone answered or time is up
    function ask(who, view, seconds, then) {
      votes = {};
      waiting = who.map(f => f.id);
      after = then;
      folk.forEach(f => ctx.view(f.id, who.includes(f) ? view(f) : idle(f)));
      ctx.cancel(timer);
      timer = ctx.wait(who.length ? seconds : 3, resolve);
    }
    function resolve() {
      ctx.cancel(timer);
      waiting = [];
      const then = after;
      after = null;
      then?.(votes);
    }
    const choose = (f, list, title, skip) => ({ k: 'buttons', title, text: ROLES[f.role][0], two: true, options: [...list.map(o => ({ id: o.id, label: o.p.name, color: o.p.color })), ...(skip ? [{ id: '-', label: skip }] : [])] });
    const tally = v => {
      const count = {};
      for (const id of Object.values(v)) if (id !== '-') count[id] = (count[id] ?? 0) + 1;
      const top = Math.max(0, ...Object.values(count));
      return Object.keys(count).filter(id => count[id] === top);
    };

    function begin() {
      say('Mira tu móvil', 'Que nadie vea tu carta.');
      folk.forEach(f => ctx.view(f.id, { k: 'buttons', title: `Eres ${ROLES[f.role][0]}`, text: ROLES[f.role][1] + (f.role === 'wolf' && alive('wolf').length > 1 ? ` Tu manada: ${alive('wolf').map(w => w.p.name).join(', ')}.` : ''), options: [{ id: 'ok', label: '🤫 Visto' }] }));
      votes = {};
      waiting = folk.map(f => f.id);
      after = nightFall;
      timer = ctx.wait(25, resolve);
    }

    function nightFall() {
      night++;
      victim = poisoned = null;
      ctx.sound('howl');
      say(`Noche ${night}`, 'El pueblo duerme… los lobos cazan.', true);
      folk.filter(f => f.alive).forEach(f => f.actor.play('Lie_Idle'));
      ask(alive('wolf'), f => choose(f, alive().filter(o => o.role !== 'wolf'), '¿A quién atacáis?'), 30, v => {
        const top = tally(v);
        victim = by(ctx.pick(top.length ? top : alive().filter(o => o.role !== 'wolf').map(o => o.id)));
        seerTurn();
      });
    }
    function seerTurn() {
      say(`Noche ${night}`, 'La vidente mira su bola de cristal…', true);
      ask(alive('seer'), f => choose(f, alive().filter(o => o !== f), '¿A quién investigas?'), 20, v => {
        for (const [id, target] of Object.entries(v)) {
          const t = by(target), note = `${t.p.name} ${t.role === 'wolf' ? 'ES un lobo 🐺' : 'no es lobo ✅'}.`;
          by(id).notes.push(note);
          return ask([by(id)], () => ({ k: 'buttons', title: note, options: [{ id: 'ok', label: 'Vale' }] }), 10, witchTurn);
        }
        witchTurn();
      });
    }
    function witchTurn() {
      say(`Noche ${night}`, 'La bruja remueve su caldero…', true);
      const witches = potions.heal || potions.poison ? alive('witch') : [];
      ask(witches, f => ({ k: 'buttons', title: `Los lobos atacan a ${victim.p.name}`, two: true, options: [
        ...(potions.heal ? [{ id: 'heal', label: '💚 Salvar', color: '#4fb286' }] : []),
        ...(potions.poison ? alive().filter(o => o !== f && o !== victim).map(o => ({ id: o.id, label: `☠️ ${o.p.name}`, color: o.p.color })) : []),
        { id: '-', label: 'No hacer nada' }],
        bot: rng => ({ a: potions.heal && rng() < .5 ? 'heal' : '-' }),
      }), 25, v => {
        const choice = Object.values(v)[0];
        if (choice === 'heal' && potions.heal) { potions.heal = false; victim = null; }
        else if (choice && choice !== '-') { potions.poison = false; poisoned = by(choice); }
        dawn();
      });
    }

    function kill(f) {
      if (!f?.alive) return;
      f.alive = false;
      f.actor.idle = 'Lie_Idle';
      f.actor.play('Death_A', true);
    }
    function over() {
      const wolves = alive('wolf').length, others = alive().length - wolves;
      if (wolves && wolves < others && night < 8) return false;
      done = true;
      const winners = folk.filter(f => (f.role === 'wolf') === !!wolves);
      say(wolves ? '¡Ganan los lobos!' : '¡El pueblo se salva!', 'Los lobos eran: ' + folk.filter(f => f.role === 'wolf').map(f => f.p.name).join(', '));
      winners.forEach(f => f.actor.play('Cheer'));
      ctx.sound(wolves ? 'howl' : 'win');
      rest();
      ctx.wait(7, () => ctx.end({ winners: winners.map(f => f.id), title: wolves ? '¡Ganan los lobos!' : '¡Gana el pueblo!' }));
      return true;
    }

    function dawn() {
      const dead = [victim, poisoned].filter(Boolean);
      folk.filter(f => f.alive).forEach(f => f.actor.play('Sit_Chair_Idle'));
      dead.forEach(kill);
      const text = dead.length ? `Han muerto: ${dead.map(f => `${f.p.name} (${ROLES[f.role][0]})`).join(' y ')}` : '¡Nadie ha muerto esta noche!';
      ctx.sound(dead.length ? 'bad' : 'good');
      say('Amanece', text);
      if (over()) return;
      rest();
      ctx.wait(5, debate);
    }
    function debate() {
      say('A debatir', 'Hablad en voz alta. ¿Quién es el lobo?');
      ask(alive(), () => ({ k: 'buttons', title: 'Debatid…', text: 'Pulsa cuando quieras votar ya', options: [{ id: 'ok', label: '🗳️ Listo para votar' }], botDelay: 2 }), 90, vote);
    }
    function vote() {
      say('Votación', 'El más votado abandona el pueblo.');
      ask(alive(), f => choose(f, alive().filter(o => o !== f), '¿Quién es el lobo?', 'Abstenerme'), 40, v => {
        const top = tally(v);
        const list = Object.entries(v).map(([a, b]) => `${by(a).p.name} → ${b === '-' ? 'nadie' : by(b).p.name}`).join(' · ');
        if (top.length === 1) {
          const out = by(top[0]);
          kill(out);
          say(`${out.p.name} era ${ROLES[out.role][0]}`, list);
          ctx.sound(out.role === 'wolf' ? 'good' : 'bad');
        } else say('Empate: nadie se va', list);
        rest();
        if (over()) return;
        ctx.wait(6, nightFall);
      });
    }

    begin();
    return {
      input(id, msg) {
        if (!waiting.includes(id) || msg.a === undefined) return;
        votes[id] = msg.a;
        waiting = waiting.filter(x => x !== id);
        ctx.view(id, { k: 'msg', title: 'Hecho ✔', text: 'Espera a los demás.' });
        ctx.sound('tap');
        if (!waiting.length) resolve();
      },
      tick() { fire.scale.y = 1 + Math.sin(ctx.time * 11) * .12; },
    };
  },
};
