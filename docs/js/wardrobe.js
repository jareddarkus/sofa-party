// Character editor on the phone, with a live 3D preview.
import * as THREE from '../vendor/three.module.js';
import { createAvatar, PEOPLE, NAMES, SLOTS, COLORS, SKINS, PAINT, MOUTHS, NOSES, preset, randomLook } from './avatar.js';

export function wardrobe(main, start, done) {
  let look = structuredClone(start.look);
  if (!PEOPLE.includes(look.head) || !PEOPLE.includes(look.body)) look = randomLook();   // saved by an older version
  look.colors ??= {};
  look.mouth ??= 'smile';
  look.nose ??= 'button';
  main.innerHTML = `<input id="name" maxlength="14" placeholder="Tu nombre">
    <canvas id="preview"></canvas>
    <div id="rows" style="flex:1;overflow-y:auto;min-height:0"></div>
    <button class="primary" id="ready">✔ ¡Listo!</button>`;
  const name = main.querySelector('#name');
  name.value = start.name;

  const canvas = main.querySelector('#preview');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 50);
  camera.position.set(0, 1.9, 6.6);
  camera.lookAt(0, 1.2, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a48f, 2.2));
  const sun = new THREE.DirectionalLight(0xfff0dd, 1.8);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const avatar = createAvatar(look);
  scene.add(avatar.group);

  let turn = .3, drag = null, last = performance.now();
  canvas.onpointerdown = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => { if (drag !== null) { turn += (e.clientX - drag) * .012; drag = e.clientX; } };
  canvas.onpointerup = () => drag = null;
  renderer.setAnimationLoop(now => {
    if (!canvas.isConnected) { renderer.setAnimationLoop(null); renderer.dispose(); return; }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    avatar.group.rotation.y = turn;
    avatar.update(Math.min((now - last) / 1000, .05));
    last = now;
    renderer.render(scene, camera);
  });

  const rows = main.querySelector('#rows');
  const change = () => { avatar.set(look); draw(); };
  function row(title, buttons) {
    const d = document.createElement('div');
    d.className = 'row';
    d.innerHTML = `<b>${title}</b>`;
    d.append(...buttons);
    return d;
  }
  function pill(text, pressed, click) {
    const b = document.createElement('button');
    b.textContent = text;
    b.setAttribute('aria-pressed', pressed);
    b.onclick = () => { click(); change(); };
    return b;
  }
  function slider(title, key) {
    const i = Object.assign(document.createElement('input'), { type: 'range', min: .8, max: 1.25, step: .01, value: look[key] });
    i.oninput = () => { look[key] = +i.value; avatar.set(look); };
    return row(title, [i]);
  }
  function draw() {
    const scroll = rows.scrollTop;
    const sideways = [...rows.children].map(r => r.scrollLeft);
    rows.replaceChildren(
      row('Personaje', [pill('🎲 Al azar', false, () => look = randomLook()), ...PEOPLE.map(f => pill(NAMES[f], look.head === f && look.body === f, () => look = { ...preset(f), colors: { ...look.colors }, mouth: look.mouth, nose: look.nose, height: look.height, width: look.width }))]),
      ...Object.entries(SLOTS).map(([slot, title]) => row(title, PEOPLE.map(f => pill(NAMES[f], look[slot] === f, () => look[slot] = f)))),
      row('Boca', Object.entries(MOUTHS).map(([k, n]) => pill(n, look.mouth === k, () => look.mouth = k))),
      row('Nariz', Object.entries(NOSES).map(([k, n]) => pill(n, look.nose === k, () => look.nose = k))),
      ...Object.entries(PAINT).map(([k, title]) => row(title + ' 🎨', [
        pill('Original', !look.colors[k], () => delete look.colors[k]),
        ...(k === 'skin' ? SKINS : COLORS).map(hex => {
          const b = pill('', false, () => look.colors[k] = hex);
          b.className = 'swatch';
          b.style.background = '#' + hex;
          if (look.colors[k] === hex) b.style.border = '4px solid #4a3428';
          return b;
        })])),
      slider('Altura', 'height'), slider('Anchura', 'width'),
    );
    rows.scrollTop = scroll;
    [...rows.children].forEach((r, i) => r.scrollLeft = sideways[i] ?? 0);
  }
  draw();
  main.querySelector('#ready').onclick = () => done({ name: name.value.trim() || 'Jugador', look });
}
