// Conquista: an original island-of-hexes strategy game. Reinforce, attack neighbours with dice, hold the most land.
import { cyl, mesh, label, THREE } from '../stage.js';
import { chip, nameTag } from './common.js';

const R = 1.25, ROUNDS = 8;
export function makeMap() {
  const hexes = [];
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2) hexes.push({ q, r });
  const near = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) === 2;
  hexes.forEach(h => h.near = hexes.map((o, i) => near(h, o) ? i : -1).filter(i => i >= 0));
  return hexes;
}

// one round of dice: attacker up to 3, defender up to 2, highest against highest, ties defend
export function roll(att, def, rng) {
  const dice = n => Array.from({ length: n }, () => 1 + Math.floor(rng() * 6)).sort((a, b) => b - a);
  const a = dice(Math.min(3, att - 1)), d = dice(Math.min(2, def));
  let lostA = 0, lostD = 0;
  for (let i = 0; i < Math.min(a.length, d.length); i++) a[i] > d[i] ? lostD++ : lostA++;
  return { a, d, lostA, lostD };
}

export default {
  create(ctx) {
    const hexes = makeMap(), players = ctx.players;
    ctx.stage.floor('#6fbbe8', 70, -.6);
    ctx.stage.camera([0, 15, 11.5], [0, 0, .5], true);
    const deal = ctx.shuffle(hexes.map((_, i) => i));
    deal.forEach((h, i) => { hexes[h].owner = i % players.length; hexes[h].army = 2; });
    hexes.forEach((h, i) => {
      h.x = R * Math.sqrt(3) * (h.q + h.r / 2);
      h.z = R * 1.5 * h.r;
      h.tile = ctx.stage.add(cyl(R * .97, R * .97, .5, players[h.owner].color, h.x, -.25, h.z, 6));
      h.tag = label('2', { size: .46, color: '#fff', bg: 'rgba(40,30,25,.65)', width: 2 });
      h.tag.position.set(h.x, 1.1, h.z + .3);
      h.tag.rotation.x = -.7;
      h.soldiers = new THREE.Group();
      h.soldiers.position.set(h.x, 0, h.z - .25);
      ctx.stage.add(h.tag, h.soldiers);
    });
    const actors = players.map((p, i) => {
      const a = ctx.stage.actor(p, .8);
      const side = i % 2 ? 1 : -1;
      a.place(side * 7.4, -.3, i < 2 ? -1.5 : 2.5, -side * 1.2);
      nameTag(ctx, a);
      return a;
    });

    let turn = 0, round = 1, phase = 'place', reserve = 0, from = null, done = false, timer;
    const owned = p => hexes.filter(h => h.owner === p).length;
    const alive = p => owned(p) > 0;

    function paint(i) {
      const h = hexes[i];
      h.tile.material = new THREE.MeshStandardMaterial({ color: players[h.owner].color, roughness: .85 });
      h.tag.userData.set?.(String(h.army));
      h.soldiers.clear();
      for (let k = 0; k < Math.min(h.army, 8); k++) {
        const x = (k % 4 - 1.5) * .34, z = Math.floor(k / 4) * .34;
        const s = new THREE.Group();
        s.add(cyl(.09, .13, .32, players[h.owner].color, 0, .16, 0, 10), mesh(new THREE.SphereGeometry(.1, 10, 8), '#f4ead9', 0, .42, 0));
        s.position.set(x, 0, z);
        h.soldiers.add(s);
      }
    }
    hexes.forEach((_, i) => paint(i));

    const canAttack = i => hexes[i].owner === turn && hexes[i].army > 1 && hexes[i].near.some(j => hexes[j].owner !== turn);

    function hud(extra = '') {
      ctx.hud(`<div class="bar">${players.map((p, i) => chip(p, ` · ${owned(i)} 🏝️`)).join('')}</div>
        <div class="panel low"><div class="big">Ronda ${round}/${ROUNDS} · ${players[turn].name}</div><div>${phase === 'place' ? `Coloca ${reserve} tropas` : 'Ataca a un vecino o termina el turno'}</div>${extra}</div>`);
    }

    function views() {
      players.forEach((p, pi) => {
        const mine = pi === turn && !done;
        const cells = hexes.map((h, i) => ({
          x: +(h.x / R * 11.3 / 1).toFixed(1), y: +(h.z / R * 11.3).toFixed(1), bg: players[h.owner].color, t: String(h.army), sel: mine && from === i,
          on: mine && (phase === 'place' ? h.owner === turn : from === null ? canAttack(i) : (h.owner !== turn && hexes[from].near.includes(i)) || canAttack(i)),
        }));
        ctx.view(p.id, {
          k: 'map', cells, title: mine ? (phase === 'place' ? `Coloca ${reserve} tropas` : from === null ? 'Elige desde dónde atacar' : '¿A quién atacas?') : `Turno de ${players[turn].name}`,
          options: mine && phase === 'attack' ? [{ id: 'end', label: '✔ Terminar turno' }] : [],
          bot: mine ? () => botChoice() : undefined, botDelay: .6,
        });
      });
    }

    function botChoice() {
      const mineIds = hexes.map((_, i) => i).filter(i => hexes[i].owner === turn);
      if (phase === 'place') {
        const border = mineIds.filter(i => hexes[i].near.some(j => hexes[j].owner !== turn));
        return { cell: border.sort((a, b) => hexes[b].army - hexes[a].army)[0] ?? mineIds[0] };
      }
      const attacks = mineIds.filter(canAttack).flatMap(i => hexes[i].near.filter(j => hexes[j].owner !== turn).map(j => ({ i, j, edge: hexes[i].army - hexes[j].army })))
        .filter(a => a.edge > 0).sort((a, b) => b.edge - a.edge);
      if (!attacks.length) return { a: 'end' };
      return { cell: from === attacks[0].i ? attacks[0].j : attacks[0].i };
    }

    function refresh(extra) { hud(extra); views(); }

    function startTurn() {
      if (done) return;
      phase = 'place'; from = null;
      reserve = Math.max(3, Math.floor(owned(turn) / 2));
      refresh();
      ctx.buzz(players[turn].id);
      actors[turn].play('Interact', false, 1);
      ctx.cancel(timer);
      timer = ctx.wait(75, timeUp);
    }
    function timeUp() {
      const mine = hexes.map((_, i) => i).filter(i => hexes[i].owner === turn);
      while (reserve > 0) { const i = ctx.pick(mine); hexes[i].army++; reserve--; paint(i); }
      endTurn();
    }
    function endTurn() {
      if (done) return;
      do { turn = (turn + 1) % players.length; if (turn === 0) round++; } while (!alive(turn));
      if (round > ROUNDS) return finish();
      startTurn();
    }
    function finish() {
      done = true;
      ctx.cancel(timer);
      const score = i => owned(i) * 100 + hexes.filter(h => h.owner === i).reduce((s, h) => s + h.army, 0);
      const best = Math.max(...players.map((_, i) => score(i)));
      const winners = players.filter((_, i) => score(i) === best);
      players.forEach((p, i) => actors[i].play(winners.includes(p) ? 'Cheer' : 'Sit_Floor_Idle'));
      ctx.banner(`¡${winners.map(p => p.name).join(' y ')} conquista la isla!`, 4);
      views();
      ctx.wait(4, () => ctx.end({ winners: winners.map(p => p.id), scores: Object.fromEntries(players.map((p, i) => [p.id, owned(i)])) }));
    }

    startTurn();
    return {
      input(id, msg) {
        if (done || id !== players[turn].id) return;
        if (msg.a === 'end' && phase === 'attack') return endTurn();
        const i = msg.cell, h = hexes[i];
        if (!h) return;
        if (phase === 'place') {
          if (h.owner !== turn) return;
          h.army++; reserve--; paint(i); ctx.sound('place');
          if (!reserve) phase = 'attack';
          return refresh();
        }
        if (h.owner === turn) { from = canAttack(i) && from !== i ? i : null; return refresh(); }
        if (from === null || !hexes[from].near.includes(i)) return;
        const source = hexes[from], res = roll(source.army, h.army, ctx.rng);
        source.army -= res.lostA; h.army -= res.lostD;
        ctx.sound('dice');
        const dice = `<div class="big"><span style="color:${players[turn].color}">🎲 ${res.a.join(' ')}</span> ⚔️ <span style="color:${players[h.owner].color}">${res.d.join(' ')}</span></div>`;
        let target = i;
        if (h.army <= 0) {
          const moved = Math.max(1, source.army - 1);
          h.owner = turn; h.army = moved; source.army -= moved;
          ctx.sound('good');
          actors[turn].play('Cheer', false, 1.5);
        }
        paint(from); paint(target);
        if (!canAttack(from)) from = null;
        if (players.filter((_, p) => alive(p)).length === 1) { hud(dice); return finish(); }
        refresh(dice);
      },
    };
  },
};
