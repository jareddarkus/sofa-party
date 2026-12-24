// Choosing who you are: ten people, arrows left and right. The ones already taken are not offered.
import * as THREE from '../vendor/three.module.js';
import { createAvatar, PEOPLE, about, preset } from './avatar.js';

export function wardrobe(main, start, done) {
  let taken = new Set(start.taken ?? []);
  const free = () => PEOPLE.filter(id => !taken.has(id));
  let id = free().includes(start.id) ? start.id : free()[0];
  main.innerHTML = `<h2>¿Quién eres?</h2>
    <div id="stage"><button id="prev" class="arrow" aria-label="Anterior">◀</button><canvas id="preview"></canvas><button id="next" class="arrow" aria-label="Siguiente">▶</button></div>
    <div id="who-is"><b></b><span></span></div>
    <div id="pips"></div>
    <button class="primary big" id="ready">✔ ¡Soy yo!</button>`;

  const canvas = main.querySelector('#preview');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 50);
  camera.position.set(0, 1.8, 6.4);
  camera.lookAt(0, 1.25, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a48f, 2.2));
  const sun = new THREE.DirectionalLight(0xfff0dd, 1.8);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const avatar = createAvatar(preset(id));
  scene.add(avatar.group);

  let turn = 0, drag = null, last = performance.now();
  // swipe the character to see the next one
  canvas.onpointerdown = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointerup = e => { if (drag !== null && Math.abs(e.clientX - drag) > 40) step(e.clientX < drag ? 1 : -1); drag = null; };
  renderer.setAnimationLoop(now => {
    if (!canvas.isConnected) { renderer.setAnimationLoop(null); renderer.dispose(); return; }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    turn += Math.min((now - last) / 1000, .05);
    avatar.group.rotation.y = Math.sin(turn * .9) * .45;
    avatar.update(Math.min((now - last) / 1000, .05));
    last = now;
    renderer.render(scene, camera);
  });

  function draw() {
    const { name, woman } = about(id);
    main.querySelector('#who-is b').textContent = name;
    main.querySelector('#who-is span').textContent = woman ? '♀ Chica' : '♂ Chico';
    main.querySelector('#who-is').className = woman ? 'she' : 'he';
    main.querySelector('#pips').replaceChildren(...free().map(other => Object.assign(document.createElement('i'), { className: other === id ? 'on' : '' })));
  }
  function show(next) { id = next; avatar.set(preset(id)); draw(); }
  function step(by) {
    const list = free();
    show(list[(list.indexOf(id) + by + list.length) % list.length]);
    navigator.vibrate?.(10);
  }
  main.querySelector('#prev').onclick = () => step(-1);
  main.querySelector('#next').onclick = () => step(1);
  main.querySelector('#ready').onclick = () => done(preset(id));
  draw();
  // somebody else picked while you were looking
  return { update(list) { taken = new Set(list); if (taken.has(id)) show(free()[0]); else draw(); } };
}
