import { box, cyl, ball, lathe, mesh, THREE } from '../stage.js';
import * as C from '../rules/chess.js';
import { teams, sideActors, table, chip, nameTag } from './common.js';

const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
const PIECE_COLOR = { w: '#f7efdc', b: '#4b4456' };
const BASE = [[0, 0], [.34, 0], [.34, .08], [.26, .14]];
// the flat version: a round counter with the piece drawn on top in the opposite colour
const faces = new Map();
function face(type, ink) {
  if (!globalThis.document) return null;
  const key = type + ink;
  if (!faces.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const g = canvas.getContext('2d');
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '200px "Segoe UI Symbol", "Noto Sans Symbols2", serif';
    g.fillText(GLYPH[type] + '\uFE0E', 128, 138);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    faces.set(key, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  }
  return faces.get(key);
}
const DISC = { w: ['#fbf8f0', '#d9d2c2', '#17141c'], b: ['#201c28', '#3d3650', '#ffffff'] };
function disc(code) {
  const [color, rim, ink] = DISC[code[0]], g = new THREE.Group();
  g.add(cyl(.43, .45, .16, color, 0, .09, 0, 40));
  const ring = mesh(new THREE.TorusGeometry(.4, .03, 8, 40), rim, 0, .17, 0);
  ring.rotation.x = -Math.PI / 2;
  g.add(ring);
  const material = face(code[1], ink);
  if (material) {
    const top = new THREE.Mesh(new THREE.PlaneGeometry(.74, .74), material);
    top.rotation.x = -Math.PI / 2;
    top.position.y = .175;
    g.add(top);
  }
  return g;
}

function piece3d(code) {
  const color = PIECE_COLOR[code[0]], g = new THREE.Group(), type = code[1];
  const body = top => g.add(lathe([...BASE, ...top], color));
  const add = (m) => g.add(m);
  if (type === 'P') { body([[.12, .34], [.2, .4], [0, .42]]); add(ball(.16, color, 0, .52, 0)); }
  if (type === 'R') { body([[.2, .55], [.29, .6], [.29, .8], [0, .8]]); for (let i = 0; i < 4; i++) add(box(.12, .14, .12, color, Math.cos(i * 1.57) * .2, .86, Math.sin(i * 1.57) * .2)); }
  if (type === 'B') { body([[.13, .6], [.22, .66], [.2, .86], [0, 1.08]]); add(ball(.07, color, 0, 1.1, 0)); }
  if (type === 'Q') { body([[.14, .75], [.28, 1.05], [0, 1]]); add(ball(.11, color, 0, 1.13, 0)); for (let i = 0; i < 6; i++) add(ball(.06, color, Math.cos(i * 1.047) * .25, 1.08, Math.sin(i * 1.047) * .25)); }
  if (type === 'K') { body([[.16, .75], [.26, 1.02], [.14, 1.1], [0, 1.1]]); add(box(.08, .32, .08, color, 0, 1.24, 0)); add(box(.24, .08, .08, color, 0, 1.26, 0)); }
  if (type === 'N') {
    body([[.22, .3], [0, .3]]);
    const neck = box(.24, .55, .3, color, 0, .55, -.02); neck.rotation.x = .25; add(neck);
    const head = box(.24, .26, .46, color, 0, .83, .1); head.rotation.x = .25; add(head);
    for (const x of [-.08, .08]) add(cyl(0, .06, .16, color, x, 1.02, -.04, 8));
    g.rotation.y = code[0] === 'w' ? Math.PI : 0;
  }
  return g;
}

export default {
  create(ctx) {
    const t = teams(ctx);
    const piece = ctx.options.chess3d ? piece3d : disc;
    let clock, game = C.newGame(), selected = null, locked = false, plies = 0, promoting = null;
    const robots = ctx.players.every(p => p.bot);
    const moving = [];
    table(ctx, 9.6, 9.6, '#8a6440');
    const pos = i => [(i % 8) - 3.5, Math.floor(i / 8) - 3.5];
    for (let i = 0; i < 64; i++) { const [x, z] = pos(i); ctx.stage.add(box(1, .1, 1, ((i >> 3) + i) % 2 ? '#8fb573' : '#f3e6c4', x, -.04, z)); }
    const marks = new THREE.Group();
    ctx.stage.add(marks);
    const hover = new THREE.Group();
    for (const [w, d, x, z] of [[1, .07, 0, -.47], [1, .07, 0, .47], [.07, 1, -.47, 0], [.07, 1, .47, 0]]) hover.add(box(w, .04, d, '#ff4f9d', x, .06, z));
    hover.visible = false;
    ctx.stage.add(hover);
    // the four pieces a pawn can become, floating over the middle of the board
    const picker = new THREE.Group();
    ctx.stage.add(picker);
    const pieces = game.board.map((code, i) => {
      if (!code) return null;
      const m = piece(code), [x, z] = pos(i);
      m.position.set(x, 0, z);
      return ctx.stage.add(m);
    });
    const actors = sideActors(ctx, t, 6.4, 0);
    actors.flat().forEach(a => nameTag(ctx, a));
    ctx.stage.camera([0, 11.4, 10.2], [0, 0, .6], true);
    const side = () => game.turn === 'w' ? 0 : 1;

    function hud(message = '') {
      const taken = s => ['Q', 'R', 'B', 'N', 'P'].map(k => GLYPH[k].repeat(Math.max(0, ({ Q: 1, R: 2, B: 2, N: 2, P: 8 })[k] - game.board.filter(p => p === s + k).length))).join('');
      ctx.hud(`<div class="bar">${chip({ name: 'Blancas: ' + t.name(0), color: '#d8c9a3' }, ' ' + taken('b'))}${chip({ name: 'Negras: ' + t.name(1), color: '#4b4456' }, ' ' + taken('w'))}</div>
        <div class="panel low big">${message || `${C.inCheck(game) ? '¡Jaque! ' : ''}Mueve ${t.mover(side()).name}`}</div>`);
    }

    function views() {
      const s = side(), mover = t.mover(s);
      for (const p of ctx.players) {
        const colour = t.of(p.id) ? 'negras' : 'blancas';
        if (p.id !== mover.id || locked) { ctx.view(p.id, { k: 'msg', title: `Mueve ${mover.name}`, text: `Juegas con ${colour}` }); continue; }
        let best = null;
        const bot = p.bot ? () => { best ??= C.botMove(game, ctx.rng, 2); return { cell: selected === best.from ? best.to : best.from }; } : undefined;
        ctx.view(p.id, { k: 'point', title: '¡Tu jugada!', text: 'Apunta a la tele y pulsa la pieza y la casilla.', bot, botDelay: .4, botEvery: .4 });
      }
    }

    function offer(m) {
      promoting = m;
      picker.add(box(5, .1, 1.5, '#2a2438', 0, 1.1, 0));
      ['Q', 'R', 'B', 'N'].forEach((type, i) => {
        const choice = piece(game.turn + type);
        choice.position.set(i * 1.15 - 1.72, 1.17, 0);
        picker.add(choice);
      });
      hud('Elige la pieza');
    }
    function choose(i) {
      const moves = C.legalMoves(game);
      const m = moves.find(m => m.from === selected && m.to === i);
      if (m?.promo) {
        // a robot takes the queen; a person says which
        if (t.mover(side()).bot) return move(moves.find(x => x.from === m.from && x.to === i && x.promo === 'Q'));
        return offer(m);
      }
      if (m) return move(m);
      selected = moves.some(m => m.from === i) && selected !== i ? i : null;
      showMarks();
    }

    function showMarks() {
      marks.clear();
      if (selected === null) return;
      const [x, z] = pos(selected);
      marks.add(box(.96, .02, .96, '#f7d154', x, .02, z));
      for (const m of C.legalMoves(game)) if (m.from === selected) { const [a, b] = pos(m.to); marks.add(cyl(.18, .18, .03, '#4f8fe0', a, .04, b)); }
    }

    function slide(obj, to) {
      const [x, z] = pos(to);
      moving.push({ obj, from: obj.position.clone(), to: new THREE.Vector3(x, 0, z), t: 0 });
    }
    function remove(i) { if (pieces[i]) { ctx.stage.root.remove(pieces[i]); pieces[i] = null; } }

    function finish(result) {
      locked = true;
      selected = null;
      hover.visible = false;
      showMarks();
      views();
      const s = result.winner === null ? -1 : result.winner === 'w' ? 0 : 1;
      ctx.banner(result.why, 4);
      if (s >= 0) { actors[s].forEach(a => a.play('Cheer')); actors[1 - s].forEach(a => a.play('Death_A', true)); ctx.sound('win'); }
      ctx.wait(5, () => ctx.end({ winners: s < 0 ? [] : t.ids(s), title: s < 0 ? result.why : `¡${result.why}! Gana ${t.name(s)}` }));
    }

    function move(m) {
      const s = side();
      if (m.enPassant) remove(m.to + (game.turn === 'w' ? 8 : -8));
      const captured = game.board[m.to] || m.enPassant;
      remove(m.to);
      slide(pieces[m.from], m.to);
      pieces[m.to] = pieces[m.from]; pieces[m.from] = null;
      if (m.castle) {
        const [a, b] = m.castle === 'K' ? [m.to + 1, m.to - 1] : [m.to - 2, m.to + 1];
        slide(pieces[a], b); pieces[b] = pieces[a]; pieces[a] = null;
      }
      if (m.promo) {
        remove(m.to);
        const q = piece(game.turn + m.promo), [x, z] = pos(m.to);
        q.position.set(x, 0, z);
        pieces[m.to] = ctx.stage.add(q);
      }
      game = C.apply(game, m);
      ctx.sound(captured ? 'hit' : 'place');
      if (captured) actors[s].forEach(a => a.play('Cheer', false, 1.2));
      selected = null;
      t.advance(s);
      showMarks();
      // only robots playing each other are ever cut short; people play by the rules to the end
      const result = C.status(game) ?? (++plies >= 240 && robots ? adjudicate() : null);
      if (result) { hud(); return finish(result); }
      if (C.inCheck(game)) ctx.sound('bell');
      hud();
      views();
      arm();
      ctx.buzz(t.mover(side()).id);
    }
    // a player who walks away does not freeze the game: after ten minutes the move is made for them
    function arm() {
      ctx.cancel(clock);
      clock = ctx.wait(600, () => { if (!locked) { picker.clear(); promoting = null; move(C.botMove(game, ctx.rng, 1)); } });
    }
    function adjudicate() {
      const v = C.evaluate(game, 'w');
      return { winner: Math.abs(v) < 150 ? null : v > 0 ? 'w' : 'b', why: 'Partida muy larga: gana quien va por delante' };
    }

    C.status(game);
    hud();
    views();
    arm();
    return {
      // robots say which square
      input(id, msg) {
        if (!locked && id === t.mover(side()).id && Number.isInteger(msg.cell) && msg.cell >= 0 && msg.cell < 64) choose(msg.cell);
      },
      pointer: () => locked ? null : t.mover(side()).id,
      point(id, at, press) {
        if (locked || id !== t.mover(side()).id) return;
        const c = Math.floor(at.x + 4), r = Math.floor(at.z + 4), on = c >= 0 && c < 8 && r >= 0 && r < 8;
        hover.visible = on && !promoting;
        if (on) hover.position.set(c - 3.5, 0, r - 3.5);
        if (!press) return;
        if (promoting) {
          const k = Math.round((at.x + 1.72) / 1.15), type = 'QRBN'[k];
          const m = type && C.legalMoves(game).find(x => x.from === promoting.from && x.to === promoting.to && x.promo === type);
          picker.clear();
          promoting = null;
          hud();
          if (m && Math.abs(at.z) < 1.4) move(m);
          return;
        }
        if (on) choose(r * 8 + c);
      },
      tick(dt) {
        for (let i = moving.length - 1; i >= 0; i--) {
          const a = moving[i];
          a.t = Math.min(1, a.t + dt * 3);
          a.obj.position.lerpVectors(a.from, a.to, a.t);
          a.obj.position.y = Math.sin(a.t * Math.PI) * .7;
          if (a.t === 1) moving.splice(i, 1);
        }
      },
    };
  },
};
