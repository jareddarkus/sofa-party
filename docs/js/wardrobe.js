// Character picker on the phone: flip through people, tap a skin and a colour, done.
import * as THREE from '../vendor/three.module.js';
import { createAvatar, PEOPLE, NAMES, preset, randomLook } from './avatar.js';

const SKINS = ['ffdcc2', 'f5c9a3', 'd99a6c', 'b9784e', '8d5a39', '65402a'];
const CLOTHES = ['ef6f6c', 'f6a04d', 'f7d154', '8cc66d', '6ab6e8', '8d7bd6', 'ee8fb7', '33333d'];

export function wardrobe(main, start, done) {
  let look = structuredClone(start.look);
  if (!PEOPLE.includes(look.head) || !PEOPLE.includes(look.body)) look = randomLook();   // saved by an older version
  look.colors ??= {};
  main.innerHTML = `<input id="name" maxlength="14" placeholder="Tu nombre">
    <div id="stage"><button id="prev" class="arrow" aria-label="Anterior">◀</button><canvas id="preview"></canvas><button id="next" class="arrow" aria-label="Siguiente">▶</button></div>
    <b id="who-is"></b>
    <div class="dots" id="skins"></div>
    <div class="dots" id="clothes"></div>
    <div class="dots"><button id="dice">🎲 Sorpréndeme</button></div>
    <button class="primary" id="ready">✔ ¡Listo!</button>`;
  const name = main.querySelector('#name');
  name.value = start.name;
  if (start.name) name.style.display = 'none';          // already said on the way in

  const canvas = main.querySelector('#preview');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 50);
  camera.position.set(0, 1.7, 6.2);
  camera.lookAt(0, 1.15, 0);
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

  function draw() {
    main.querySelector('#who-is').textContent = NAMES[look.head];
    for (const [id, key, colors] of [['#skins', 'skin', SKINS], ['#clothes', 'body', CLOTHES]]) {
      main.querySelector(id).replaceChildren(...colors.map(hex => {
        const b = document.createElement('button');
        b.className = 'swatch';
        b.style.background = '#' + hex;
        b.setAttribute('aria-label', key === 'skin' ? 'Piel' : 'Color de ropa');
        b.setAttribute('aria-pressed', look.colors[key] === hex);
        b.onclick = () => { look.colors[key] = hex; change(); };
        return b;
      }));
    }
  }
  const change = () => { avatar.set(look); draw(); };
  // a new person keeps your skin, and comes in their own clothes
  function step(by) {
    const next = PEOPLE[(PEOPLE.indexOf(look.head) + by + PEOPLE.length) % PEOPLE.length];
    look = { ...preset(next), colors: look.colors.skin ? { skin: look.colors.skin } : {} };
    change();
  }
  main.querySelector('#prev').onclick = () => step(-1);
  main.querySelector('#next').onclick = () => step(1);
  main.querySelector('#dice').onclick = () => { look = randomLook(); change(); };
  draw();
  main.querySelector('#ready').onclick = () => done({ name: name.value.trim() || 'Jugador', look });
}
