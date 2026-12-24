import { box, cyl, mesh, THREE } from '../stage.js';
import { winner, bestMove, dropCell } from '../rules/lines.js';
import { teams, sideActors, dropper, chip, nameTag } from './common.js';

const COLORS = ['#ef6f6c', '#f7c531'];
export default {
  create(ctx) {
    const t = teams(ctx), fall = dropper(), W = 7, H = 6;
    const cells = Array(W * H).fill(null);
    let side = 0, locked = false, turnTimer, hover = 3;
    ctx.stage.floor('#9fd07a', 50);
    const at = i => [(i % W - 3) * 1.1, (H - Math.floor(i / W)) * 1.1 - .2];
    // the frame: a blue panel with round holes
    const shape = new THREE.Shape();
    shape.moveTo(-4.15, 0); shape.lineTo(4.15, 0); shape.lineTo(4.15, 7.15); shape.lineTo(-4.15, 7.15);
    for (let i = 0; i < W * H; i++) {
      const hole = new THREE.Path();
      hole.absarc(...at(i), .43, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .1, bevelEnabled: false, curveSegments: 20 });
    ctx.stage.add(mesh(geo, '#3f74c9', 0, 0, .22), mesh(geo, '#3f74c9', 0, 0, -.32));
    for (const x of [-4.35, 4.35]) ctx.stage.add(box(.4, 7.4, 1, '#2f5da8', x, 3.6, 0), box(.7, .3, 2.6, '#2f5da8', x, .15, 0));
    const actors = sideActors(ctx, t, 6, .5);
    actors.flat().forEach(a => nameTag(ctx, a));
    ctx.stage.camera([0, 5, 16], [0, 3.6, 0], true);
    const disc = s => { const d = cyl(.47, .47, .34, COLORS[s]); d.rotation.x = Math.PI / 2; return d; };
    const waiting = [disc(0), disc(1)];
    waiting.forEach(d => ctx.stage.add(d));
    const showWaiting = () => waiting.forEach((d, s) => { d.visible = s === side && !locked; d.position.set((hover - 3) * 1.1, 7.8, 0); });

    function hud() {
      ctx.hud(`<div class="bar">${chip({ name: '🔴 ' + t.name(0), color: COLORS[0] })}${chip({ name: '🟡 ' + t.name(1), color: COLORS[1] })}</div>
        <div class="panel low big">Turno de ${t.mover(side).name}</div>`);
    }
    function views() {
      const mover = t.mover(side);
      const hint = bestMove([...cells], W, H, 4, side, true, 3, ctx.rng);
      for (const p of ctx.players) {
        const mine = p.id === mover.id && !locked;
        ctx.view(p.id, {
          k: 'grid', cols: W, title: mine ? '¡Elige columna!' : `Turno de ${mover.name}`, text: `Eres ${t.of(p.id) ? '🟡' : '🔴'}`,
          cells: cells.map((v, i) => ({ t: '', on: mine && dropCell(cells, W, H, i % W) >= 0, bg: v === null ? '#dbe8ff' : COLORS[v] })),
          bot: mine ? () => ({ cell: hint }) : undefined,
        });
      }
    }
    function turn() {
      showWaiting();
      hud();
      views();
      ctx.buzz(t.mover(side).id);
      ctx.cancel(turnTimer);
      turnTimer = ctx.wait(45, () => play(cells.indexOf(null) % W));
    }
    function play(col) {
      const i = dropCell(cells, W, H, col);
      if (locked || i < 0) return;
      cells[i] = side;
      hover = col;
      const d = disc(side), [x, y] = at(i);
      d.position.set(x, 0, 0);
      ctx.stage.add(d);
      fall.add(d, y, () => ctx.sound('place'));
      t.advance(side);
      const won = winner(cells, W, H, 4);
      if (won || !cells.includes(null)) {
        locked = true;
        ctx.cancel(turnTimer);
        showWaiting();
        views();
        if (won) {
          actors[won.side].forEach(a => a.play('Cheer'));
          actors[1 - won.side].forEach(a => a.play('Sit_Floor_Idle'));
          won.line.forEach(j => { const [lx, ly] = at(j); ctx.stage.add(mesh(new THREE.TorusGeometry(.47, .09, 10, 32), '#fff', lx, ly, .36)); });
          ctx.banner(`¡Cuatro en línea de ${t.name(won.side)}!`, 3);
          ctx.sound('win');
        } else ctx.banner('Tablero lleno: empate', 3);
        ctx.wait(4, () => ctx.end({ winners: won ? t.ids(won.side) : [] }));
        return;
      }
      side = 1 - side;
      turn();
    }
    turn();
    return {
      input(id, msg) { if (id === t.mover(side).id && Number.isInteger(msg.cell)) play(msg.cell % W); },
      tick: dt => fall.tick(dt),
    };
  },
};
