// The phone's motion sensors. iPhones only hand them over if asked from inside a tap, so it is asked on the first one.
const sensors = () => [globalThis.DeviceMotionEvent, globalThis.DeviceOrientationEvent].filter(Boolean);
let allowed = sensors().every(s => !s.requestPermission), asking = null;
const waiting = [];
export const granted = () => allowed;
export const onGranted = fn => allowed ? fn() : waiting.push(fn);
export function askMotion() {
  if (allowed) return Promise.resolve(true);
  if (asking) return asking;
  // both requests must start inside the same tap, before anything is awaited
  const answers = sensors().map(s => s.requestPermission ? s.requestPermission() : Promise.resolve('granted'));
  return asking = Promise.all(answers).then(all => {
    allowed = all.every(a => a === 'granted');
    if (allowed) waiting.splice(0).forEach(fn => fn());
    return allowed;
  }).catch(() => false).finally(() => asking = null);
}

// Holding the phone like a steering wheel: -1 full left, 1 full right.
let wheel = null;
export const steering = fn => wheel = fn;
globalThis.addEventListener?.('devicemotion', e => {
  const g = e.accelerationIncludingGravity;
  if (!wheel || g?.x == null) return;
  // the product is the same whichever way round the phone lies, and on iPhone and Android alike
  const angle = Math.atan2(g.y * (Math.sign(g.x) || 1), Math.hypot(g.x, g.z * .5)) * 180 / Math.PI;
  wheel(Math.max(-1, Math.min(1, Math.sign(angle) * Math.max(0, Math.abs(angle) - 3) / 32)), angle);
});
