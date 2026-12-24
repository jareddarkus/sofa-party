// A goal net that really hangs: knots on a grid, held to the frame, pushed about by the ball.
import { cyl, THREE } from '../stage.js';

export const NET_DEPTH = 2.3;

export function goalNet(stage, side, W, GOAL, HEIGHT) {
  const knots = [], ties = [], sign = side ? 1 : -1;
  const front = sign * W, top = sign * (W + 1.6), foot = sign * (W + NET_DEPTH);
  const knot = (x, y, z, pinned) => knots.push({ x, y, z, px: x, py: y, pz: z, pinned }) - 1;
  const tie = (a, b) => { const p = knots[a], q = knots[b]; ties.push([a, b, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * 1.04]); };
  function sheet(cols, rows, at) {
    const ids = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) ids.push(knot(...at(i / cols, j / rows), i === 0 || j === 0 || i === cols || j === rows));
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i;
      if (i < cols) tie(ids[k], ids[k + 1]);
      if (j < rows) tie(ids[k], ids[k + cols + 1]);
    }
  }
  // roof and back are one sheet: crossbar, down to the back bar, down to the ground
  sheet(22, 14, (u, v) => {
    const z = (u * 2 - 1) * GOAL;
    if (v <= .4) { const k = v / .4; return [front + (top - front) * k, HEIGHT - .35 * k, z]; }
    const k = (v - .4) / .6;
    return [top + (foot - top) * k, (HEIGHT - .35) * (1 - k), z];
  });
  for (const end of [-1, 1]) sheet(6, 10, (u, v) => [front + (top + (foot - top) * v - front) * u, (HEIGHT - .35 * u) * (1 - v), end * GOAL]);

  // the back half of the frame
  const rod = (a, b) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), along = to.clone().sub(from);
    const m = cyl(.07, .07, along.length(), '#eef1f6', 0, 0, 0, 8);
    m.position.copy(from).addScaledVector(along, .5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
    stage.add(m);
  };
  for (const end of [-1, 1]) {
    const z = end * GOAL;
    rod([front, HEIGHT, z], [top, HEIGHT - .35, z]);
    rod([top, HEIGHT - .35, z], [foot, .05, z]);
    rod([front, .05, z], [foot, .05, z]);
  }
  rod([top, HEIGHT - .35, -GOAL], [top, HEIGHT - .35, GOAL]);
  rod([foot, .05, -GOAL], [foot, .05, GOAL]);

  const points = new Float32Array(ties.length * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .85 }));
  lines.frustumCulled = false;
  stage.add(lines);
  const draw = () => {
    ties.forEach(([a, b], n) => {
      const p = knots[a], q = knots[b], i = n * 6;
      points[i] = p.x; points[i + 1] = p.y; points[i + 2] = p.z; points[i + 3] = q.x; points[i + 4] = q.y; points[i + 5] = q.z;
    });
    geometry.attributes.position.needsUpdate = true;
  };

  function step(h, ball, radius, time) {
    for (const k of knots) {
      if (k.pinned) continue;
      const vx = (k.x - k.px) * .97, vy = (k.y - k.py) * .97, vz = (k.z - k.pz) * .97;
      k.px = k.x; k.py = k.y; k.pz = k.z;
      k.x += vx + sign * Math.sin(time * 2 + k.z * 1.7 + k.y) * .6 * h * h;      // a breath of wind
      k.y += vy - 6 * h * h;
      k.z += vz;
      if (k.y < .03) k.y = .03;
    }
    for (let pass = 0; pass < 4; pass++) {
      for (const [a, b, rest] of ties) {
        const p = knots[a], q = knots[b], dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.hypot(dx, dy, dz);
        if (d <= rest) continue;                                                // string pulls, never pushes
        const wp = p.pinned ? 0 : 1, wq = q.pinned ? 0 : 1;
        if (!(wp + wq)) continue;
        const f = (d - rest) / d / (wp + wq);
        p.x += dx * f * wp; p.y += dy * f * wp; p.z += dz * f * wp;
        q.x -= dx * f * wq; q.y -= dy * f * wq; q.z -= dz * f * wq;
      }
      for (const k of knots) {
        if (k.pinned) continue;
        const dx = k.x - ball.x, dy = k.y - ball.y, dz = k.z - ball.z, d = Math.hypot(dx, dy, dz);
        if (d >= radius + .05 || d === 0) continue;
        const f = (radius + .05 - d) / d;
        k.x += dx * f; k.y += dy * f; k.z += dz * f;
      }
    }
  }
  draw();
  let time = 0;
  return {
    // a blast shoves every loose knot away from it, and the net billows
    blast(x, y, z) {
      for (const k of knots) {
        if (k.pinned) continue;
        const dx = k.x - x, dy = k.y - y, dz = k.z - z, d = Math.hypot(dx, dy, dz) || 1, push = .5 / (1 + d * .4);
        k.x += dx / d * push; k.y += dy / d * push; k.z += dz / d * push;
      }
    },
    update(dt, ball, radius) {
      const n = Math.min(6, Math.ceil(dt * 120));
      for (let i = 0; i < n; i++) step(dt / n, ball, radius, time += dt / n);
      draw();
    },
  };
}
