// Browser check: plays every game by tapping the real phone controls (js/controls.js), as fake human players.
// On the TV page with ?fast: (await import('/../tests/phones.js')) or paste into the console.
window.playAsPhones = async function (gameId, count = 3, seconds = 900) {
  const { renderView } = await import(new URL('js/controls.js', location.href));
  const players = sofa.players();
  players.length = 0;
  for (let i = 0; i < count; i++) players.push({ id: 'h' + i, name: 'H' + i, color: ['#ef6f6c', '#4f8fe0', '#4fb286', '#f6a04d', '#8d7bd6', '#e573b5', '#f7d154', '#5cc'][i], look: undefined, bot: false, connected: true });
  sofa.action('play', gameId);
  while (!sofa.match()) await new Promise(r => setTimeout(r, 50));
  const match = sofa.match();
  const phones = players.map(p => {
    const main = document.createElement('div');
    main.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:640px;opacity:0;z-index:-1;overflow:hidden';
    document.body.append(main);
    return { id: p.id, main, seen: null };
  });
  const errors = [], sent = {};
  const oldError = window.onerror;
  window.onerror = m => errors.push(String(m));
  const any = list => list[Math.random() * list.length | 0];
  const pointer = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true }));
  const capture = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = () => {};
  let t = 0;
  try {
    while (!match.over && t < seconds) {
      for (const phone of phones) {
        const view = match.views.get(phone.id);
        if (!view) continue;
        const io = { send: g => { sent[view.k] = (sent[view.k] ?? 0) + 1; match.input(phone.id, g); }, act: () => {}, color: '#f00' };
        if (view !== phone.seen) { phone.seen = view; renderView(phone.main, view, io); }
        const m = phone.main, pad = m.querySelector('#pad');
        if (view.k === 'buttons' || view.k === 'cards') any([...m.querySelectorAll('[data-i]:not([disabled])')])?.click();
        else if (view.k === 'grid') any([...m.querySelectorAll('[data-i]:not([disabled])')])?.click();
        else if (view.k === 'map') {
          const cells = [...m.querySelectorAll('g[data-on="1"]')], end = m.querySelector('[data-a]');
          if (end && Math.random() < .2) end.click(); else any(cells)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        } else if (view.k === 'text') { const input = m.querySelector('#t'); input.value = any(['gato', 'casa', 'sol']); m.querySelector('#s').click(); }
        else if (view.k === 'draw') { const c = m.querySelector('#drawpad'); pointer(c, 'pointerdown', 40, 100); pointer(c, 'pointermove', 200, 200); pointer(c, 'pointerup', 200, 200); }
        else if (view.k === 'swing' && pad) { pointer(pad, 'pointerdown', 180, 500); pointer(pad, 'pointerup', 180 + Math.random() * 80 - 40, 250); }
        else if (view.k === 'aim' && pad) { pointer(pad, 'pointerdown', 180, 300); pointer(pad, 'pointermove', 190, 290); pointer(pad, 'pointerup', 190, 290); }
        else if (view.k === 'stick') {
          const base = m.querySelector('#stick'), r = base.getBoundingClientRect();
          pointer(base, 'pointerdown', r.x + Math.random() * r.width, r.y + Math.random() * r.height);
          const act = m.querySelector('[data-p]');
          if (act && Math.random() < .5) pointer(act, 'pointerdown', 0, 0);
        }
      }
      sofa.advance(.9);
      t += .9;
      await new Promise(r => setTimeout(r, 0));
    }
  } catch (e) { errors.push(e.stack || String(e)); }
  Element.prototype.setPointerCapture = capture;
  window.onerror = oldError;
  phones.forEach(p => p.main.remove());
  return { gameId, count, over: match.over, gameSeconds: Math.round(t), sent, errors: errors.slice(0, 3) };
};
