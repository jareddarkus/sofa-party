// A phone may only choose what its screen is offering right now: late, doubled or made-up taps are dropped.
function offered(view, msg) {
  const option = () => !!view.options?.some(o => !o.disabled && o.id === msg.a);
  const cell = () => Number.isInteger(msg.cell) && !!view.cells?.[msg.cell]?.on;
  switch (view?.k) {
    case 'buttons': case 'cards': return option();
    case 'grid': return cell();
    case 'map': return cell() || option();
    case 'msg': case 'howto': return false;
    default: return true;
  }
}

// Runs one game. No DOM here, so every game can also be played headless by bots in tests.
export function createMatch(game, players, env) {
  const rng = env.rng ?? Math.random;
  const views = new Map();
  const timers = [];
  const botTimers = new Map();
  let time = 0, over = false, nextTimer = 1, api;

  const ctx = {
    players,
    stage: env.stage,
    options: env.options ?? {},
    rng,
    rand: n => Math.floor(rng() * n),
    pick: list => list[Math.floor(rng() * list.length)],
    shuffle(list) {
      const a = [...list];
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    },
    get time() { return time; },
    player: id => players.find(p => p.id === id),
    view(id, view) {
      views.set(id, view);
      botTimers.set(id, time + (view.botDelay ?? .7 + rng() * 1.1));
      env.sendView?.(id, view);
    },
    viewAll(make) { for (const p of players) ctx.view(p.id, typeof make === 'function' ? make(p) : make); },
    buzz: id => env.buzz?.(id),
    hud: html => env.hud?.(html),
    banner: (text, seconds = 2) => env.banner?.(text, seconds),
    sound: name => env.sound?.(name),
    speak: (text, lang) => env.speak?.(text, lang),
    sketch: env.sketch ?? { show() {}, stroke() {}, clear() {}, hide() {} },
    wait(seconds, fn) {
      const id = nextTimer++;
      timers.push({ id, at: time + seconds, fn });
      return id;
    },
    cancel(id) { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
    end(result) {
      if (over) return;
      over = true;
      timers.length = 0;
      env.onEnd?.({ scores: {}, winners: [], title: '', ...result });
    },
  };

  api = game.create(ctx);

  function botInput(id, view) {
    if (view.bot) return view.bot(rng);
    switch (view.k) {
      case 'buttons': case 'cards': {
        const open = (view.options ?? []).filter(o => !o.disabled);
        return open.length ? { a: ctx.pick(open).id } : null;
      }
      case 'grid': case 'map': {
        const open = view.cells.map((c, i) => c.on ? i : -1).filter(i => i >= 0);
        return open.length ? { cell: ctx.pick(open) } : null;
      }
      case 'text': return { text: ctx.pick(['gato', 'casa', 'sol', 'pizza', 'robot', 'luna']) };
      case 'draw': return { stroke: Array.from({ length: 8 }, () => [rng(), rng()]), color: '#333', w: 6 };
      case 'swing': return { swing: { power: .45 + rng() * .5, dir: rng() * .8 - .4, spin: rng() * .6 - .3 } };
      case 'aim': return { shoot: { x: rng() * .5 - .25, y: rng() * .5 - .25, power: .7 + rng() * .3 } };
      case 'stick': return view.buttons?.length && rng() < .3 ? { press: ctx.pick(view.buttons).id } : { stick: [rng() * 2 - 1, rng() * 2 - 1] };
      default: return null;
    }
  }

  return {
    get over() { return over; },
    views,
    input(id, msg) {
      if (over || !ctx.player(id) || !msg || typeof msg !== 'object') return;
      // letting go of a stick or a held button always counts
      if (msg.stick || msg.down === false || offered(views.get(id), msg)) api.input?.(id, msg);
    },
    tick(dt) {
      if (over) return;
      time += dt;
      for (;;) {
        timers.sort((a, b) => a.at - b.at || a.id - b.id);
        if (!timers.length || timers[0].at > time || over) break;
        timers.shift().fn();
      }
      for (const p of players) {
        if (!p.bot || over) continue;
        const view = views.get(p.id), at = botTimers.get(p.id);
        if (!view || at === undefined || time < at) continue;
        // continuous controls repeat; everything else answers once per view
        const every = view.botEvery ?? { stick: .35, swing: 2.2, aim: 2.5, draw: 1 }[view.k];
        if (every) botTimers.set(p.id, time + every); else botTimers.delete(p.id);
        const msg = botInput(p.id, view);
        if (msg) api.input?.(p.id, msg);
      }
      if (!over) api.tick?.(dt);
    },
    // games played by pointing at the television
    get pointer() { return api.pointer?.() ?? null; },
    point(id, at, press) { if (!over && ctx.player(id)) api.point?.(id, at, press); },
    resend(id) { const v = views.get(id); if (v) env.sendView?.(id, v); },
    dispose() { over = true; api.dispose?.(); },
  };
}
