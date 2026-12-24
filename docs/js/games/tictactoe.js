import { box, cyl, mesh, THREE } from '../stage.js';
import { winner, bestMove } from '../rules/lines.js';
import { teams, sideActors, table, dropper, chip, nameTag } from './common.js';

const COLORS = ['#ef6f6c', '#4f8fe0'];
export default {
  create(ctx) {
    const t = teams(ctx), wins = [0, 0];
    let cells, side = 0, starter = 0, pieces = [], locked = false, turnTimer;
    const fall = dropper();
    table(ctx, 8, 8);
    for (const v of [-1, 1]) ctx.stage.add(box(.18, .12, 6.6, '#fffaf0', v * 1.15, .01, 0), box(6.6, .12, .18, '#fffaf0', 0, .01, v * 1.15));
    const actors = sideActors(ctx, t, 5.6);
    actors.flat().forEach(a => nameTag(ctx, a));
    ctx.stage.camera([0, 11, 10], [0, 0, .4], true);
    const at = i => [(i % 3 - 1) * 2.3, (Math.floor(i / 3) - 1) * 2.3];

    function piece(i, s) {
      const [x, z] = at(i);
      let obj;
      if (s === 0) {
        obj = new THREE.Group();
        for (const r of [Math.PI / 4, -Math.PI / 4]) { const bar = box(1.9, .34, .38, COLORS[0]); bar.rotation.y = r; obj.add(bar); }
      } else { obj = mesh(new THREE.TorusGeometry(.66, .22, 16, 36), COLORS[1]); obj.rotation.x = Math.PI / 2; }
      obj.position.set(x, 0, z);
      ctx.stage.add(obj);
      pieces.push(obj);
      fall.add(obj, .22, () => ctx.sound('place'));
    }

    function hud() {
      ctx.hud(`<div class="bar">${chip({ name: '✕ ' + t.name(0), color: COLORS[0] }, ` · ${wins[0]}`)}${chip({ name: '◯ ' + t.name(1), color: COLORS[1] }, ` · ${wins[1]}`)}</div>`
        + `<div class="panel low big">Turno de ${t.mover(side).name}</div>`);
    }

    function views() {
      const mover = t.mover(side);
      const hint = bestMove(cells, 3, 3, 3, side, false, 4, ctx.rng);
      for (const p of ctx.players) {
        const mine = p.id === mover.id && !locked;
        ctx.view(p.id, {
          k: 'grid', cols: 3, title: mine ? '¡Te toca!' : `Turno de ${mover.name}`, text: `Eres ${t.of(p.id) ? '◯' : '✕'}`,
          cells: cells.map(v => ({ t: v === null ? '' : v ? '◯' : '✕', on: mine && v === null, fg: v === null ? null : COLORS[v] })),
          bot: mine ? rng => ({ cell: rng() < .8 ? hint : cells.map((v, i) => v === null ? i : -1).filter(i => i >= 0)[0] }) : undefined,
        });
      }
    }

    function round() {
      pieces.forEach(p => ctx.stage.root.remove(p));
      pieces = [];
      cells = Array(9).fill(null);
      side = starter;
      locked = false;
      turn();
    }

    function turn() {
      hud();
      views();
      ctx.buzz(t.mover(side).id);
      ctx.cancel(turnTimer);
      turnTimer = ctx.wait(45, () => play(cells.indexOf(null)));
    }

    function play(i) {
      if (locked || cells[i] !== null) return;
      cells[i] = side;
      piece(i, side);
      t.advance(side);
      const won = winner(cells, 3, 3, 3);
      if (won || !cells.includes(null)) {
        locked = true;
        ctx.cancel(turnTimer);
        starter = 1 - starter;
        views();
        if (won) {
          wins[won.side]++;
          ctx.sound('good');
          ctx.banner(`¡Punto para ${t.name(won.side)}!`);
          actors[won.side].forEach(a => a.play('Cheer', false, 2.5));
          actors[1 - won.side].forEach(a => a.play('Death_A', true, 2.5));
          won.line.forEach(j => { const [x, z] = at(j); ctx.stage.add(cyl(1, 1, .06, '#f7d154', x, -.02, z)); pieces.push(ctx.stage.root.children.at(-1)); });
        } else ctx.banner('Tablas');
        round.count = (round.count ?? 0) + 1;
        hud();
        ctx.wait(3, () => {
          if (wins[0] === 2 || wins[1] === 2 || round.count >= 5) {
            const s = wins[0] === wins[1] ? -1 : wins[0] > wins[1] ? 0 : 1;
            ctx.end({ winners: s < 0 ? [] : t.ids(s), scores: Object.fromEntries(ctx.players.map(p => [p.id, wins[t.of(p.id)]])) });
          } else round();
        });
        return;
      }
      side = 1 - side;
      turn();
    }

    round.count = 0;
    round();
    return {
      input(id, msg) { if (id === t.mover(side).id && Number.isInteger(msg.cell)) play(msg.cell); },
      tick: dt => fall.tick(dt),
    };
  },
};
