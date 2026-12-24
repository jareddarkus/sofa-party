import { THREE, box, label } from '../stage.js';

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const chip = (p, extra = '') => `<span class="pill" style="border-color:${p.color}">${esc(p.name)}${extra}</span>`;
export const scoreboard = (players, score, extra = () => '') => `<div class="scores">${players.map(p => chip(p, ` · ${score(p)}${extra(p)}`)).join('')}</div>`;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// two teams that take turns; inside a team, members take turns too
export function teams(ctx) {
  const sides = [ctx.players.filter((_, i) => i % 2 === 0), ctx.players.filter((_, i) => i % 2 === 1)];
  const next = [0, 0];
  return {
    sides,
    of: id => sides[0].some(p => p.id === id) ? 0 : 1,
    mover: side => sides[side][next[side] % sides[side].length],
    advance: side => next[side]++,
    name: side => sides[side].map(p => p.name).join(' + '),
    ids: side => sides[side].map(p => p.id),
  };
}

// the two teams standing at either side of a board
export function sideActors(ctx, t, x = 6, z = 1) {
  return t.sides.map((side, s) => side.map((p, i) => {
    const actor = ctx.stage.actor(p);
    const dir = s ? 1 : -1;
    actor.place(dir * (x + (i % 2) * .9), 0, z - i * 1.5 + side.length * .5, -dir * 1.1);
    return actor;
  }));
}

export function table(ctx, w, d, color = '#c79a6b') {
  ctx.stage.floor('#e9d3a8', 50, -1.2);
  ctx.stage.add(box(w, .4, d, color, 0, -.25, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) ctx.stage.add(box(.4, .8, .4, '#8a6440', x * (w / 2 - .4), -.8, z * (d / 2 - .4)));
}

export function nameTag(ctx, actor, height = 3) {
  const tag = label(actor.player.name, { size: .36, bg: actor.player.color, color: '#fff', width: 4 });
  tag.position.y = height;
  actor.group.add(tag);
  actor.tag = tag;
  return tag;
}

// drops an object from height with a little bounce
export function dropper() {
  const items = [];
  return {
    add(object, y, done) { object.position.y = y + 4; items.push({ object, y, v: 0, done }); },
    tick(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.v -= 30 * dt;
        it.object.position.y += it.v * dt;
        if (it.object.position.y <= it.y) {
          it.object.position.y = it.y;
          if (it.v < -3) { it.v *= -.3; continue; }
          items.splice(i, 1);
          it.done?.();
        }
      }
    },
  };
}
export { THREE };
