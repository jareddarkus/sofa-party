// Wii-style pointers on the TV, one per person, in their colour.
const HAND = '<svg viewBox="0 0 48 56"><path d="M15 4c3 0 5 2 5 5v17l15 3c5 1 8 5 7 10l-2 10c-1 4-4 6-8 6H20c-3 0-5-1-7-4L3 36c-2-3 2-8 6-5l1 2V9c0-3 2-5 5-5z" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>';

export function createCursors(layer, onPress) {
  const list = new Map();
  let pointed = new Set();
  const under = c => document.elementFromPoint(c.x * innerWidth, c.y * innerHeight)?.closest('[data-act]:not(:disabled)');
  return {
    move(player, x, y) {
      let c = list.get(player.id);
      if (!c) {
        const el = document.createElement('div');
        el.className = 'cursor';
        el.innerHTML = `${HAND}<b></b>`;
        layer.append(el);
        list.set(player.id, c = { el, x, y });
      }
      c.tx = Math.max(0, Math.min(1, +x || 0));
      c.ty = Math.max(0, Math.min(1, +y || 0));
      c.el.style.setProperty('--c', player.color);
      c.el.querySelector('b').textContent = player.name;
    },
    press(id) {
      const c = list.get(id);
      if (!c || layer.classList.contains('hidden')) return;
      c.x = c.tx; c.y = c.ty;
      c.el.classList.remove('press');
      void c.el.offsetWidth;
      c.el.classList.add('press');
      onPress(id, under(c));
    },
    drop(id) { list.get(id)?.el.remove(); list.delete(id); },
    update(dt, visible) {
      layer.classList.toggle('hidden', !visible);
      const next = new Set();
      const k = 1 - Math.exp(-dt * 18);                  // smooth out the hand tremor
      for (const c of visible ? list.values() : []) {
        c.x += (c.tx - c.x) * k;
        c.y += (c.ty - c.y) * k;
        c.el.style.translate = `${c.x * innerWidth}px ${c.y * innerHeight}px`;
        const target = under(c);
        if (target) next.add(target);
        // pointing at the top or bottom of a long list scrolls it
        const box = target?.closest('#menu') ?? (c.y > .85 || c.y < .12 ? document.querySelector('#menu:not(.hidden)') : null);
        if (box && (c.y > .85 || c.y < .12)) box.scrollTop += (c.y > .5 ? 1 : -1) * 320 * dt;
      }
      for (const el of pointed) if (!next.has(el)) el.classList.remove('pointed');
      for (const el of next) el.classList.add('pointed');
      pointed = next;
    },
  };
}
