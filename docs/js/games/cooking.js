// Cocina loca: co-op kitchen. Fetch, chop, cook, plate and serve before the customers leave.
import { box, cyl, ball, label, THREE } from '../stage.js';
import { esc, clamp, nameTag } from './common.js';
import { prop } from '../props.js';

const TIME = 150, W = 6, D = 4;
const FOOD = { lechuga: { icon: '🥬', color: '#7cc95a', chop: true }, tomate: { icon: '🍅', color: '#e2483d', chop: true }, carne: { icon: '🥩', color: '#c96a6a', cook: true }, pan: { icon: '🍞', color: '#e0a85a' } };
export const RECIPES = [
  { name: 'Ensalada', needs: ['lechuga', 'tomate'], points: 30 },
  { name: 'Hamburguesa', needs: ['carne', 'pan'], points: 40 },
  { name: 'Completa', needs: ['carne', 'lechuga', 'pan'], points: 60 },
];
export const matches = (contents, needs) => contents.length === needs.length && [...contents].sort().join() === [...needs].sort().join();
const ready = f => FOOD[f.type].chop ? f.state === 'chopped' : FOOD[f.type].cook ? f.state === 'cooked' : true;

export default {
  create(ctx) {
    ctx.stage.floor('#d9c7a0', 40, -.05);
    for (let x = -W; x <= W; x++) for (let z = -D; z <= D; z++) if ((x + z) % 2) ctx.stage.add(box(1, .02, 1, '#c9b48a', x, -.03, z));
    const stations = [];
    const add = (kind, x, z, extra = {}) => {
      const s = { kind, x, z, item: null, progress: 0, ...extra };
      const color = { crate: '#b58152', board: '#e9d3a8', stove: '#4a4a55', plates: '#cfd8dd', serve: '#4fb286', trash: '#6b6b6b', counter: '#f3e6c4' }[kind];
      ctx.stage.add(box(1.25, .8, 1.05, color, x, .4, z), box(1.33, .1, 1.13, '#8a6440', x, .84, z));
      if (kind === 'crate') ctx.stage.add(prop(`food/crate_${{ lechuga: 'lettuce', tomate: 'tomatoes', carne: 'steak', pan: 'buns' }[s.food]}`, { at: [x, .89, z], w: 1.05 }));
      if (kind === 'board') ctx.stage.add(prop('food/cuttingboard', { at: [x, .89, z], w: .95 }), prop('food/knife', { at: [x + .5, .89, z + .12], h: .45 }));
      if (kind === 'stove') ctx.stage.add(cyl(.42, .36, .08, '#222', x, .92, z), prop('food/pan_A', { at: [x, .95, z], w: 1.05 }));
      if (kind === 'plates') for (let i = 0; i < 3; i++) ctx.stage.add(prop('food/plate', { at: [x, .89 + i * .09, z], w: .9 }));
      if (kind === 'serve') ctx.stage.add(prop('food/food_dinner', { at: [x, .89, z - .15], w: .55 }));
      if (kind === 'trash') ctx.stage.add(cyl(.34, .28, .3, '#444', x, 1, z));
      const icon = { crate: FOOD[s.food]?.icon, board: '🔪', stove: '🔥', plates: '🍽️', serve: '🛎️', trash: '🗑️' }[kind];
      if (icon) { const l = label(icon, { size: .55, width: 1 }); l.position.set(x, .45, z + .57); ctx.stage.add(l); }
      s.view = new THREE.Group();
      s.view.position.set(x, 1, z);
      ctx.stage.add(s.view);
      s.gauge = box(1, .08, .08, '#f7d154', x, 1.75, z);
      s.gauge.visible = false;
      ctx.stage.add(s.gauge);
      stations.push(s);
      return s;
    };
    ['lechuga', 'tomate', 'carne', 'pan'].forEach((food, i) => add('crate', -4.5 + i * 1.4, -D, { food }));
    add('plates', 1.6, -D); add('serve', 3.2, -D); add('serve', 4.6, -D);
    add('board', -W, -1.6); add('board', -W, .2); add('stove', W, -1.6); add('stove', W, .2);
    add('trash', W, 2.2);
    for (const x of [-4, -2.4, 2.4, 4]) add('counter', x, D);
    add('counter', -.7, .2); add('counter', .7, .2);
    ctx.stage.camera([0, 12, 10], [0, 0, .2], true);

    const chefs = ctx.players.map((p, i) => {
      const actor = ctx.stage.actor(p, .7);
      const x = -2.5 + i * 1.7;
      actor.place(x, 0, 2);
      nameTag(ctx, actor);
      const hands = new THREE.Group();
      hands.position.set(0, 1.9, .9);
      actor.group.add(hands);
      return { p, id: p.id, actor, hands, x, z: 2, input: [0, 0], held: null, moving: false };
    });
    const orders = [];
    let score = 0, left = TIME, nextOrder = 0, served = 0, done = false;
    const target = 90 + ctx.players.length * 60;

    function itemMesh(item) {
      const g = new THREE.Group();
      if (!item) return g;
      const food = (name, y, w) => g.add(prop(`food/food_ingredient_${name}`, { at: [0, y, 0], w }));
      const PLATED = { lechuga: 'lettuce_slice', tomate: 'tomato_slices', carne: 'burger_cooked', pan: 'bun_bottom' };
      if (item.plate) {
        g.add(prop('food/plate', { w: 1 }));
        [...item.plate].sort((a, b) => (b === 'pan') - (a === 'pan')).forEach((f, i) => food(PLATED[f], .08 + i * .13, .6));
      } else if (item.state === 'burnt') food('burger_trash', 0, .65);
      else if (item.state === 'chopped') food(item.type === 'lechuga' ? 'lettuce_chopped' : 'tomato_slices', 0, .7);
      else if (item.state === 'cooked') food('burger_cooked', 0, .65);
      else food({ lechuga: 'lettuce', tomate: 'tomato', carne: 'steak', pan: 'bun' }[item.type], 0, .65);
      return g;
    }
    function redraw(holder, item) { holder.clear(); holder.add(itemMesh(item)); }
    const sync = (s, c) => { redraw(s.view, s.item); redraw(c.hands, c.held); };

    const nearest = c => {
      let best = null, d = 1.5;
      for (const s of stations) { const k = Math.hypot(s.x - c.x, s.z - c.z); if (k < d) { d = k; best = s; } }
      return best;
    };

    function use(c) {
      if (ctx.time < (c.next ?? 0)) return;
      c.next = ctx.time + .22;                       // hammering the button chops no faster
      const s = nearest(c);
      if (!s) return;
      const held = c.held, item = s.item;
      if (s.kind === 'crate') { if (!held) c.held = { type: s.food, state: 'raw' }; }
      else if (s.kind === 'plates') { if (!held) c.held = { plate: [] }; }
      else if (s.kind === 'trash') { if (held?.plate) held.plate.length ? held.plate = [] : c.held = null; else c.held = null; }
      else if (s.kind === 'serve') {
        const i = held?.plate ? orders.findIndex(o => matches(held.plate, o.needs)) : -1;
        if (i < 0) { if (held) { ctx.sound('bad'); ctx.buzz(c.id); } return; }
        const [order] = orders.splice(i, 1);
        const points = order.points + Math.round(order.left / 5);
        score += points; served++;
        c.held = null;
        c.actor.play('Cheer', false, 1);
        ctx.sound('bell');
        ctx.banner(`+${points} ${order.name} servida`, 1.5);
      } else if (held?.plate && item && !item.plate && ready(item)) { held.plate.push(item.type); s.item = null; s.progress = 0; }
      else if (held && !held.plate && item?.plate) { if (!ready(held)) return; item.plate.push(held.type); c.held = null; }
      else if (held && !item) {
        if (s.kind === 'board' && (held.plate || !FOOD[held.type].chop || held.state !== 'raw')) return;
        if (s.kind === 'stove' && (held.plate || !FOOD[held.type].cook || held.state !== 'raw')) return;
        s.item = held; s.by = c.id; c.held = null; s.progress = 0;
      } else if (s.kind === 'board' && !held && item?.state === 'raw') {
        s.progress += .26;
        c.actor.play('1H_Melee_Attack_Chop', true, .5);
        ctx.stage.fx.dust(c.actor.group.position.x, .9, c.actor.group.position.z, 4, '#ffffff', .5);
        ctx.sound('hit');
        if (s.progress >= 1) { item.state = 'chopped'; s.progress = 0; ctx.sound('good'); }
        redraw(s.view, s.item);
        return;
      } else if (!held && item) { c.held = item; s.item = null; s.progress = 0; }
      else return;
      ctx.sound('place');
      sync(s, c);
      hud();
    }

    // ---- bots: always work on the oldest order ----
    function goal(c) {
      if (!orders.length) return null;
      const mine = s => s.item && s.by === c.id;
      const free = kind => stations.find(s => s.kind === kind && !s.item);
      const at = (kind, test = () => true) => stations.find(s => s.kind === kind && test(s));
      const plateAt = stations.find(s => mine(s) && s.item.plate);
      const held = c.held, have = held?.plate ?? plateAt?.item.plate ?? [];
      // each bot prefers its own order, but follows its plate
      const fits = o => have.every(f => o.needs.includes(f));
      const own = orders[chefs.indexOf(c) % orders.length];
      const order = fits(own) ? own : orders.find(fits);
      if (!order) return held ? at('trash') : plateAt;
      const missing = order.needs.filter(f => !have.includes(f));
      if (held?.plate) {
        if (!missing.length) return at('serve');
        return stations.find(s => mine(s) && !s.item.plate && missing.includes(s.item.type) && ready(s.item)) ?? free('counter');
      }
      if (held) {
        if (held.state === 'burnt' || !missing.includes(held.type)) return at('trash');
        if (FOOD[held.type].chop && held.state === 'raw') return free('board') ?? free('counter');
        if (FOOD[held.type].cook && held.state === 'raw') return free('stove') ?? free('counter');
        return plateAt ?? free('counter');
      }
      if (plateAt && !missing.length) return plateAt;
      const busy = stations.find(s => mine(s) && !s.item.plate && (s.item.state === 'burnt' || !missing.includes(s.item.type)));
      if (busy) return busy;
      const chopping = stations.find(s => mine(s) && s.kind === 'board' && s.item.state === 'raw');
      if (chopping) return chopping;
      const loose = stations.find(s => mine(s) && !s.item.plate && missing.includes(s.item.type) && ready(s.item));
      if (loose) return plateAt ? loose : at('plates');
      const waiting = stations.find(s => mine(s) && s.kind === 'counter' && !s.item.plate && s.item.state === 'raw' && (FOOD[s.item.type].chop || FOOD[s.item.type].cook));
      if (waiting && free(FOOD[waiting.item.type].chop ? 'board' : 'stove')) return waiting;
      const next = missing.find(f => !stations.some(s => mine(s) && s.item.type === f));
      if (next) return at('crate', s => s.food === next);
      return plateAt ? null : at('plates');
    }
    function botMove(c) {
      const s = goal(c);
      if (!s) return { stick: [0, 0] };
      const tx = clamp(s.x, -W + .9, W - .9), tz = clamp(s.z, -D + .9, D - .9);
      let gx = tx, gz = tz;
      // walk round the middle island instead of into it
      const blocked = (x0, z0) => Array.from({ length: 20 }, (_, i) => (i + 1) / 20).some(k => Math.abs(x0 + (tx - x0) * k) < 1.7 && Math.abs(z0 + (tz - z0) * k - .2) < .9);
      if (blocked(c.x, c.z)) {
        const side = (Math.abs(c.x) > 1 ? Math.sign(c.x) : Math.sign(tx) || 1) * 2.3;
        gx = side;
        gz = Math.abs(c.x - side) > .4 ? c.z : tz < .2 ? -1.6 : 2;
      }
      const dx = gx - c.x, dz = gz - c.z, d = Math.hypot(dx, dz);
      if (Math.hypot(tx - c.x, tz - c.z) < .6 && nearest(c) === s) return { press: 'use' };
      return { stick: [dx / (d || 1) * Math.min(1, d), dz / (d || 1) * Math.min(1, d)] };
    }

    function hud() {
      ctx.hud(`<div class="bar" style="align-items:flex-start">${orders.map(o => `<div class="pill" style="text-align:center;border-color:${o.left < 15 ? '#ef6f6c' : '#eadfc8'}">${o.name}<br>${o.needs.map(f => FOOD[f].icon).join('')}<br><small>${Math.ceil(o.left)}s</small></div>`).join('')}</div>
        <div class="panel low big">💰 ${score} / ${target} &nbsp; ⏱ ${Math.ceil(left)}</div>`);
    }

    ctx.players.forEach(p => {
      const c = chefs.find(o => o.id === p.id);
      ctx.view(p.id, { k: 'stick', title: '🍳 ¡A cocinar!', text: 'Muévete y pulsa Usar junto a cada mesa.', buttons: [{ id: 'use', label: 'Usar' }], bot: () => botMove(c), botEvery: .2 });
    });
    ctx.banner('Corta la verdura, cocina la carne, emplata y sirve', 4);

    return {
      input(id, msg) {
        const c = chefs.find(c => c.id === id);
        if (!c || done) return;
        if (msg.stick) c.input = [clamp(+msg.stick[0] || 0, -1, 1), clamp(+msg.stick[1] || 0, -1, 1)];
        if (msg.press === 'use') use(c);
      },
      tick(dt) {
        if (done) return;
        const before = Math.ceil(left);
        left -= dt;
        if ((nextOrder -= dt) <= 0 && orders.length < 4) {
          const r = served + orders.length < 2 ? RECIPES[(served + orders.length) % 2] : ctx.pick(RECIPES);
          orders.push({ ...r, left: 75 });
          nextOrder = Math.max(12, 30 - ctx.players.length * 4);
          ctx.sound('pop');
          hud();
        }
        for (let i = orders.length - 1; i >= 0; i--) if ((orders[i].left -= dt) <= 0) { orders.splice(i, 1); score = Math.max(0, score - 10); ctx.sound('bad'); }
        for (const s of stations) {
          if (s.kind === 'stove' && s.item && s.item.state !== 'burnt') {
            s.progress += dt / 8;
            if (s.item.state === 'raw' && s.progress >= 1) { s.item.state = 'cooked'; redraw(s.view, s.item); ctx.sound('bell'); }
            if (s.progress >= 2.6) { s.item.state = 'burnt'; redraw(s.view, s.item); ctx.sound('bad'); }
          }
          const show = !!s.item && s.progress > 0 && (s.kind === 'board' || s.kind === 'stove');
          s.gauge.visible = show;
          if (show) s.gauge.scale.x = Math.min(1, s.progress);
          if (show && s.kind === 'stove') s.gauge.material = s.gauge.material.clone(), s.gauge.material.color.set(s.progress > 1.8 ? '#ef6f6c' : s.progress > 1 ? '#4fb286' : '#f7d154');
        }
        // chefs are solid: two of them never share a spot
        for (const a of chefs) for (const b of chefs) {
          const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
          if (a === b || d >= .8) continue;
          const push = (.8 - d) / 2, nx = d > .001 ? dx / d : 1, nz = d > .001 ? dz / d : 0;
          a.x = clamp(a.x + nx * push, -W + .8, W - .8); a.z = clamp(a.z + nz * push, -D + .85, D - .85);
          b.x = clamp(b.x - nx * push, -W + .8, W - .8); b.z = clamp(b.z - nz * push, -D + .85, D - .85);
        }
        for (const c of chefs) {
          const [ix, iz] = c.input, speed = 5;
          const moving = Math.hypot(ix, iz) > .15;
          const pose = c.held ? (moving ? 'Carry_Run' : 'Carry_Walk') : moving ? 'Running_A' : 'Idle';
          if (moving) {
            c.x = clamp(c.x + ix * speed * dt, -W + .8, W - .8);
            c.z = clamp(c.z + iz * speed * dt, -D + .85, D - .85);
            if (Math.abs(c.x) < 1.6 && Math.abs(c.z - .2) < .85) c.z = c.z > .2 ? 1.05 : -.65;      // the middle island
            c.actor.group.rotation.y = Math.atan2(ix, iz);
          }
          if (pose !== c.pose && !(c.actor.busy > 0 && !moving)) { c.pose = pose; c.actor.play(pose); if (c.held && !moving) c.actor.avatar?.play('Idle'); }
          c.actor.group.position.set(c.x, 0, c.z);
        }
        if (Math.ceil(left) !== before) hud();
        if (left <= 0) {
          done = true;
          const won = score >= target;
          chefs.forEach(c => c.actor.play(won ? 'Cheer' : 'Sit_Floor_Idle'));
          ctx.end({ winners: won ? ctx.players.map(p => p.id) : [], scores: Object.fromEntries(ctx.players.map(p => [p.id, score])), title: won ? `¡Gran servicio! ${score} puntos, ${served} platos` : `Cocina cerrada: ${score} de ${target}` });
        }
      },
    };
  },
};
