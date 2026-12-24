// Everything around the playing area: sky, stadium stands with a lively audience, floodlights,
// flags, and countryside beyond. Built fresh for each game by the TV page.
import * as THREE from '../vendor/three.module.js';
import { label } from './stage.js';
import { prop } from './props.js';
import { water } from './water.js';

// half width of the playing area and how far back it reaches, for each game
const ARENA = {
  archery: { x: 10, back: -27 }, bowling: { x: 7.5, back: -19 }, chess: { x: 10, back: -8 }, connect4: { x: 9, back: -7 },
  conquest: { x: 13, back: -11 }, cooking: { x: 9.5, back: -7.5 }, creatures: { x: 9.5, back: -8 }, drawing: { x: 10, back: -6 },
  football: { x: 15, back: -11 }, impostor: { x: 8.5, back: -7 }, pingpong: { x: 9, back: -7.5 }, poker: { x: 9.5, back: -7.5 },
  tennis: { x: 11.5, back: -16 }, tictactoe: { x: 9, back: -7 }, trivia: { x: 11, back: -9 }, werewolf: { x: 10.5, back: -10 },
  whoismost: { x: 10, back: -6 }, sumo: { x: 11, back: -10.5 }, lobby: { x: 12, back: -10 }, results: { x: 10, back: -6 },
};
const SKY = {
  day: { top: '#3f86e0', mid: '#8fc9f4', low: '#ffe3bd', sun: '#fff2c4', ground: '#86bf6a' },
  evening: { top: '#4a4fb0', mid: '#a58ad8', low: '#ffc48a', sun: '#ffd58a', ground: '#7fae66' },
  night: { top: '#0e1233', mid: '#27275e', low: '#5a4a8a', sun: '#e8ecff', ground: '#33465a' },
};
const THEME = { werewolf: 'night', impostor: 'evening', poker: 'evening', trivia: 'evening', whoismost: 'evening', bowling: 'evening' };

const rnd = (a, b) => a + Math.random() * (b - a);
const any = list => list[Math.floor(Math.random() * list.length)];
const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...extra });

function sky(colors) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(colors.top) }, mid: { value: new THREE.Color(colors.mid) }, low: { value: new THREE.Color(colors.low) }, sun: { value: new THREE.Color(colors.sun) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, mid, low, sun; varying vec3 d;
      void main(){
        float h = clamp(d.y, 0., 1.);
        vec3 c = mix(low, mid, smoothstep(0., .18, h));
        c = mix(c, top, smoothstep(.18, .75, h));
        float s = max(dot(d, normalize(vec3(-.45, .28, -.85))), 0.);
        c += sun * (pow(s, 600.) + pow(s, 24.) * .35);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 20), material);
  dome.renderOrder = -1;
  return dome;
}

let glowTexture;
function glow(color, size, opacity = 1) {
  if (!glowTexture) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fill.addColorStop(0, 'rgba(255,255,255,1)'); fill.addColorStop(.35, 'rgba(255,255,255,.45)'); fill.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fill; g.fillRect(0, 0, 64, 64);
    glowTexture = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size);
  return s;
}

// ---- the audience: a few instanced parts, animated together ----
const SHIRTS = ['#ef6f6c', '#4f8fe0', '#4fb286', '#f7d154', '#8d7bd6', '#f59a4a', '#f48fb8', '#fbf7ee', '#3fb6c6'];
const SKINS = ['#ffdcc0', '#f5c9a3', '#e0a97e', '#b97a52', '#8a5638'];
const HAIRS = ['#2b2030', '#5a3825', '#a0622d', '#e2b554', '#c9564b', '#dfe4ea'];

export function audience(seats) {
  const n = seats.length, group = new THREE.Group();
  const part = (geometry, count, colors) => {
    const m = new THREE.InstancedMesh(geometry, std('#ffffff'), count);
    for (let i = 0; i < count; i++) m.setColorAt(i, new THREE.Color(colors(i)));
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const people = seats.map(s => ({ ...s, skin: any(SKINS), shirt: any(SHIRTS), phase: rnd(0, 6.28), keen: rnd(.6, 1.3), size: rnd(.9, 1.1), delay: rnd(0, .45), now: 'idle', up: 0, raise: 0, lean: 0, clap: 0 }));
  const body = part(new THREE.CapsuleGeometry(.24, .28, 6, 14), n, i => people[i].shirt);
  const head = part(new THREE.SphereGeometry(.25, 18, 14), n, i => people[i].skin);
  const hair = part(new THREE.SphereGeometry(.27, 18, 10, 0, Math.PI * 2, 0, Math.PI * .52), n, () => any(HAIRS));
  const eyes = part(new THREE.SphereGeometry(.035, 8, 6), n * 2, () => '#2b2030');
  const arms = part(new THREE.CapsuleGeometry(.07, .26, 4, 8), n * 2, i => people[i >> 1].shirt);

  const base = new THREE.Object3D(), bit = new THREE.Object3D(), m = new THREE.Matrix4();
  base.add(bit);
  function place(mesh, i, x, y, z, rx = 0, rz = 0) {
    bit.position.set(x, y, z);
    bit.rotation.set(rx, 0, rz);
    bit.updateMatrix();
    mesh.setMatrixAt(i, m.multiplyMatrices(base.matrix, bit.matrix));
  }
  let time = 0, kind = 'idle', until = 0, changed = 0, nextWave = rnd(14, 30);
  function update(dt) {
    time += dt;
    if (kind !== 'idle' && time > until) { kind = 'idle'; changed = time; }
    if (kind === 'idle' && time > nextWave) { react('wave', 5); nextWave = time + rnd(20, 40); }
    people.forEach((p, i) => {
      if (p.now !== kind && time - changed > p.delay) p.now = kind;       // nobody reacts on the very same frame
      let up = Math.abs(Math.sin(time * 1.6 * p.keen + p.phase)) * .04, raise = 0, lean = 0, clap = 0;
      if (p.now === 'cheer') { up = Math.abs(Math.sin(time * 9 * p.keen + p.phase)) * .35; raise = 1; }
      else if (p.now === 'clap') { clap = 1; up *= 2; }
      else if (p.now === 'ooh') { lean = .28; raise = .45; up = .08; }
      else if (p.now === 'sad') { lean = .22; up = -.1; }
      else if (p.now === 'wave') {
        const k = Math.max(0, 1 - Math.abs(p.order - ((time - until + 5) / 4 * 1.3 - .15)) * 7);
        up += k * .35; raise = k;
      } else if (Math.sin(time * .7 * p.keen + p.phase * 7) > .96) clap = 1;
      const ease = Math.min(1, dt * 7);
      p.up += (up - p.up) * Math.min(1, dt * 18);
      p.raise += (raise - p.raise) * ease;
      p.lean += (lean - p.lean) * ease;
      p.clap += (clap - p.clap) * ease;
      ({ up, lean } = p);
      const beat = .5 + .5 * Math.sin(time * 15 + p.phase);
      base.position.set(p.x, p.y + up, p.z);
      base.rotation.set(0, p.ry, 0);
      base.scale.setScalar(p.size);
      base.updateMatrix();
      place(body, i, 0, .36, 0, lean);
      place(head, i, 0, .86 - lean * .2, lean * .45, lean);
      place(hair, i, 0, .89 - lean * .2, lean * .45 - .02, lean - .28);
      for (const side of [-1, 1]) {
        const j = i * 2 + (side > 0 ? 1 : 0);
        place(eyes, j, side * .09, .88 - lean * .28, lean * .45 + .235);
        // one continuous blend: hanging, raised overhead, or clapping in front
        const c = p.clap * (1 - p.raise), mix = (a, b) => a + (b - a) * c;
        place(arms, j, mix(side * (.3 + p.raise * .02), side * (.1 + beat * .1)), mix(.42 + p.raise * .42, .46), mix(lean * .2, .26),
          mix(0, -1.3), mix(side * (.35 + p.raise * 2.4), side * .5));
      }
    });
    for (const mesh of [body, head, hair, eyes, arms]) mesh.instanceMatrix.needsUpdate = true;
  }
  function react(name, seconds = 2.2) { if (name !== kind) changed = time; kind = name; until = time + seconds; }
  update(0);
  return { group, update, react };
}

// stepped stand facing +z, `width` wide; returns it and the seats on it in world space
export function stand(width, rows, accent) {
  const group = new THREE.Group(), seats = [];
  const concrete = std('#cfc6e8'), trim = std(accent), dark = std('#5b4f86');
  const put = (w, h, d, mat, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.receiveShadow = true; group.add(b); return b; };
  for (let r = 0; r < rows; r++) {
    const h = .55 + r * .55, z = -r * .95;
    put(width, h, .95, r % 2 ? concrete : std('#ded6f2'), 0, h / 2, z).userData.surface = 'court';
    for (let x = -width / 2 + .55; x <= width / 2 - .5; x += .78) if (Math.random() > .08) seats.push({ x: x + rnd(-.08, .08), y: h - .08, z: z - .05 });
  }
  put(width, .75, .16, trim, 0, .38, .56);                    // front barrier
  put(width, .12, .22, std('#fbf7ee'), 0, .8, .56);
  put(width + .3, rows * .55 + 1.3, .25, dark, 0, (rows * .55 + 1.3) / 2, -(rows - .4) * .95);
  return { group, seats };
}

// flying games bring their own world: only the sky, which travels with the camera
function openSky(dark) {
  const colors = dark ? SKY.night : SKY.day, root = new THREE.Group(), dome = sky(colors);
  root.add(dome);
  if (dark) dome.add(stars(80));
  return { root, night: dark, colors, fog: [130, 330], react() {}, update(dt, camera) { dome.position.copy(camera.position); } };
}

// the title exactly as on the first screen: white board, black "We", blue "Party!", with depth
function logo(width) {
  if (!globalThis.document) return new THREE.Object3D();
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 320;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath(); g.roundRect(6, 6, 1012, 308, 60); g.fill();
  g.font = '900 220px Nunito, "Segoe UI", system-ui, sans-serif';
  g.textBaseline = 'middle';
  const we = g.measureText('We').width, start = (1024 - we - g.measureText('Party!').width) / 2;
  for (const [text, x, face, depth] of [['We', start, '#111111', '#cfcad8'], ['Party!', start + we, '#2f6fe4', '#1c479c']]) {
    g.fillStyle = depth; g.fillText(text, x, 168);
    g.fillStyle = face; g.fillText(text, x, 156);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, width * 320 / 1024), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, fog: false }));
}

function stars(radius) {
  const at = [];
  for (let i = 0; i < 700; i++) {
    const a = i * 2.39996, y = .08 + ((i * 97) % 700) / 760, r = Math.sqrt(1 - y * y) * radius;
    at.push(Math.cos(a) * r, y * radius, Math.sin(a) * r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 1.8, sizeAttenuation: false, transparent: true, opacity: .85, fog: false }));
}

export function createScenery(game, stage, dark = false) {
  if (game === 'planes' || game === 'karts') return openSky(dark);
  const sea = game === 'sumo' || game === 'trivia';
  const { x, back } = ARENA[game] ?? ARENA.lobby;
  const ground = stage.ground ?? 0, theme = dark ? 'night' : THEME[game] ?? 'day', colors = SKY[theme], night = theme === 'night';
  const spooky = THEME[game] === 'night';
  const root = new THREE.Group(), lamps = [], flashes = [], sparks = [], motes = [];
  root.add(sky(colors));
  if (night) root.add(stars(120));
  const land = new THREE.Mesh(new THREE.CircleGeometry(110, 64), std(game === 'conquest' ? '#4ea3d8' : colors.ground));
  land.rotation.x = -Math.PI / 2;
  land.position.y = ground - .12;
  land.receiveShadow = true;
  land.userData.surface = game === 'conquest' ? null : 'grass';
  root.add(sea ? water({ size: 260, y: ground, wave: .22 }) : land);

  // three stands round the back and sides, open towards the camera
  const seats = [], wide = x * 2 + 1;
  const addStand = (width, rows, accent, px, pz, ry) => {
    const s = stand(width, rows, accent);
    s.group.position.set(px, ground, pz);
    s.group.rotation.y = ry;
    s.group.updateMatrix();
    for (const seat of s.seats) {
      const p = new THREE.Vector3(seat.x, seat.y, seat.z).applyMatrix4(s.group.matrix);
      seats.push({ x: p.x, y: p.y, z: p.z, ry, order: (p.x + x + 4) / (x * 2 + 8) });
    }
    root.add(s.group);
  };
  const side = Math.max(9, 3 - back);
  addStand(wide, 5, '#ef6f6c', 0, back - .8, 0);
  addStand(side, 4, '#4f8fe0', -x - 1.8, back + side / 2 - .5, Math.PI / 2);
  addStand(side, 4, '#4fb286', x + 1.8, back + side / 2 - .5, -Math.PI / 2);
  const crowd = audience(seats);
  root.add(crowd.group);

  // floodlights
  const pole = std('#8d86ab', { metalness: .3, roughness: .5 }), lens = new THREE.MeshBasicMaterial({ color: '#fff3cf' });
  for (const px of [-x - 4.5, -x * .5, x * .5, x + 4.5]) {
    const far = Math.abs(px) > x, pz = back - (far ? 3 : 5.8), h = far ? 8.5 : 7.2;
    const tower = new THREE.Group();
    tower.position.set(px, ground, pz);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.14, .26, h, 10), pole);
    mast.position.y = h / 2;
    const head = new THREE.Group();
    head.position.y = h;
    head.add(new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.1, .3), pole));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const l = new THREE.Mesh(new THREE.CircleGeometry(.22, 16), lens); l.position.set((i - 1) * .55, (j - .5) * .5, .17); head.add(l); }
    const halo = glow('#ffdf9a', night ? 6 : 4, night ? .9 : .55);
    halo.position.z = .5;
    head.add(halo);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: night ? .16 : .045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.geometry.translate(0, -4.5, 0);
    beam.rotation.set(-.75, 0, -Math.sign(px) * .3);
    head.add(beam);
    head.lookAt(new THREE.Vector3(-px, -h * .8, 14));
    tower.add(mast, head);
    root.add(tower);
    lamps.push({ beam, halo, phase: rnd(0, 6) });
  }

  // bunting across the back, flags and the big screen
  const flag = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.22, 0, 0), new THREE.Vector3(.22, 0, 0), new THREE.Vector3(0, -.45, 0)]);
  flag.computeVertexNormals();
  const count = Math.floor((x * 2 + 8) / .62);
  for (let i = 0; i < count; i++) {
    const k = i / (count - 1), m = new THREE.Mesh(flag, std(SHIRTS[i % 7], { side: THREE.DoubleSide }));
    m.position.set(-x - 4 + k * (x * 2 + 8), ground + 5.6 - Math.sin(k * Math.PI * 4) ** 2 * .7, back - 4.4);
    root.add(m);
  }
  for (const [i, sx] of [-1, 1].entries()) for (let j = 0; j < 3; j++) root.add(prop(`props/flag_${['red', 'blue', 'yellow', 'green'][(i * 2 + j) % 4]}`, { at: [sx * (x - .2 - j * 2.6), ground + .8, back - .3], h: 1.7, shadow: false }));
  const screen = logo(6.4);
  screen.position.set(0, ground + 4.6, back - 4.6);
  root.add(screen);

  // rocks, bushes, barrels and crates round the edges of the pitch
  for (const sx of sea ? [] : [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const at = [sx * (x + rnd(-.1, 1)), ground, rnd(1, 9)];
      root.add(prop(`nature/rock_single_${any(['A', 'B', 'C', 'D', 'E'])}`, { at, ry: rnd(0, 6), w: rnd(.5, 1.2) }));
      root.add(prop('city/bush', { at: [at[0] + sx * rnd(.3, 1), ground, at[2] + rnd(-.8, .8)], w: rnd(.7, 1.3) }));
    }
    if (spooky) {
      for (let i = 0; i < 4; i++) root.add(prop(any(['night/pumpkin_orange_jackolantern', 'night/pumpkin_orange', 'night/gravestone']), { at: [sx * (x - rnd(.4, 1.4)), ground, rnd(-3, 7)], ry: -sx * .6, w: rnd(.6, 1) }));
      root.add(prop('night/post_lantern', { at: [sx * (x - 1), ground, 4], h: 2.6, ry: sx > 0 ? Math.PI : 0 }));
    } else {
      root.add(prop('props/barrel', { at: [sx * (x + .2), ground, rnd(-.5, .5)], h: 1.1 }), prop('props/crate_A_big', { at: [sx * (x + .4), ground, 1.3], w: .9, ry: rnd(0, 1) }));
      root.add(prop('city/streetlight', { at: [sx * (x + 1.6), ground, 7], h: 3.4, ry: -sx * Math.PI / 2 }));
    }
  }
  // countryside and sky beyond the stadium
  const trees = spooky ? ['night/tree_pine_orange_large', 'night/tree_pine_yellow_medium', 'night/tree_dead_large'] : ['nature/tree_single_A', 'nature/tree_single_B', 'nature/trees_A_large', 'nature/trees_B_medium'];
  for (let i = 0; i < 90; i++) {
    const px = rnd(-48, 48), pz = rnd(-48, 12);
    if (sea || (Math.abs(px) < x + 8 && pz > back - 8)) continue;
    const name = any(trees);
    root.add(prop(name, { at: [px, ground - .1, pz], ry: rnd(0, 6), h: name.includes('trees_') ? rnd(2.6, 4) : rnd(3, 5.5), shadow: false }));
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.05 + .9 * i / 8), r = rnd(52, 70);
    root.add(prop(any(['nature/hills_A_trees', 'nature/hills_B_trees', 'nature/mountain_A_grass_trees', 'nature/mountain_B_grass_trees', 'nature/mountain_C_grass']), { at: [Math.cos(a) * r, ground - 1, Math.sin(a) * r], ry: rnd(0, 6), w: rnd(22, 32), shadow: false }));
  }
  const clouds = [];
  for (let i = 0; i < (spooky ? 3 : 10); i++) {
    const c = prop(any(['nature/cloud_big', 'nature/cloud_small']), { at: [rnd(-50, 50), rnd(9, 24), rnd(-60, -35)], w: rnd(5, 11), shadow: false });
    clouds.push(c);
    root.add(c);
  }
  // drifting motes (fireflies at night), camera flashes in the stands
  for (let i = 0; i < 45; i++) {
    const s = glow(night ? '#d8ff8a' : '#ffe9b0', night ? rnd(.12, .25) : rnd(.05, .12), .8);
    s.position.set(rnd(-x, x), ground + rnd(.4, 6), rnd(back, 8));
    motes.push({ s, x: s.position.x, y: s.position.y, phase: rnd(0, 6) });
    root.add(s);
  }
  for (let i = 0; i < 7; i++) { const s = glow('#ffffff', 1.3, 0); flashes.push({ s, next: rnd(0, 6) }); root.add(s); }

  function burst(px, py, pz, color) {
    for (let i = 0; i < 34; i++) {
      const s = glow(color, rnd(.3, .6));
      s.position.set(px, py, pz);
      const a = rnd(0, 6.28), b = Math.acos(rnd(-1, 1)), v = rnd(2.5, 4.5);
      sparks.push({ s, vx: Math.sin(b) * Math.cos(a) * v, vy: Math.cos(b) * v, vz: Math.sin(b) * Math.sin(a) * v, life: rnd(.8, 1.4) });
      root.add(s);
    }
  }
  let time = 0, excited = 0, pending = [];
  return {
    root, night, colors,
    react(name) {
      if (name === 'big') {
        crowd.react('cheer', 3.5);
        excited = 3.5;
        for (let i = 0; i < 5; i++) pending.push({ at: time + i * .35, x: rnd(-x, x), y: ground + rnd(4, 6.5), z: back + rnd(-2, 1) });
      } else if (name === 'cheer') crowd.react('cheer', 1.8);
      else crowd.react(name, name === 'clap' ? 1.2 : 2);
    },
    update(dt) {
      time += dt;
      excited = Math.max(0, excited - dt);
      crowd.update(dt);
      while (pending.length && pending[0].at <= time) { const b = pending.shift(); burst(b.x, b.y, b.z, any(SHIRTS.slice(0, 7))); }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const k = sparks[i];
        k.life -= dt;
        k.vy -= 3 * dt;
        k.s.position.x += k.vx * dt; k.s.position.y += k.vy * dt; k.s.position.z += k.vz * dt;
        k.s.material.opacity = Math.min(1, k.life);
        if (k.life <= 0) { root.remove(k.s); k.s.material.dispose(); sparks.splice(i, 1); }
      }
      for (const l of lamps) {
        l.beam.rotation.z = Math.sin(time * (excited ? 4 : .4) + l.phase) * (excited ? .5 : .18);
        l.halo.material.opacity = (night ? .85 : .5) + Math.sin(time * 3 + l.phase) * .08 + (excited ? .3 : 0);
      }
      for (const c of clouds) { c.position.x += dt * .5; if (c.position.x > 55) c.position.x = -55; }
      for (const m of motes) { m.s.position.x = m.x + Math.sin(time * .5 + m.phase) * .8; m.s.position.y = m.y + Math.sin(time * .9 + m.phase * 2) * .4; }
      for (const f of flashes) {
        f.next -= dt * (excited ? 8 : 1);
        if (f.next <= 0 && seats.length) { const p = any(seats); f.s.position.set(p.x, p.y + .8, p.z + .3); f.next = rnd(2, 7); f.s.material.opacity = 1; }
        else f.s.material.opacity = Math.max(0, f.s.material.opacity - dt * 6);
      }
    },
  };
}
