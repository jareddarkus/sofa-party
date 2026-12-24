// Camera depth of field: whatever the camera is looking at stays crisp, the rest melts into soft round bokeh.
import * as THREE from '../vendor/three.module.js';

export function depthOfField(renderer) {
  const buffer = new THREE.Vector2();
  let target = null, amount = 0;
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { colour: { value: null }, depth: { value: null }, texel: { value: new THREE.Vector2() }, near: { value: .1 }, far: { value: 300 }, focus: { value: 14 }, range: { value: 4 }, radius: { value: 0 } },
    vertexShader: 'varying vec2 uvs; void main(){ uvs = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D colour, depth; uniform vec2 texel; uniform float near, far, focus, range, radius; varying vec2 uvs;
      float away(vec2 at){ float z = (near * far) / (far - texture2D(depth, at).x * (far - near)); return z; }
      float blur(float z){ return clamp((abs(z - focus) - range) / (focus * .55), 0., 1.); }
      void main(){
        float z = away(uvs), mine = blur(z) * radius;
        vec4 sum = texture2D(colour, uvs);
        float total = 1.;
        // a golden-angle spiral fills the lens evenly; bright points weigh more, which draws the round highlights
        float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * .7;
        for (int i = 1; i < 64; i++) {
          float r = sqrt(float(i) / 64.) * radius, a = float(i) * 2.39996 + turn;
          vec2 at = uvs + vec2(cos(a), sin(a)) * r * texel;
          float sz = away(at), theirs = blur(sz) * radius;
          if (sz > z) theirs = min(theirs, mine);               // the background never bleeds over someone in focus
          float w = smoothstep(r - 1.5, r + 1.5, theirs);
          vec4 c = texture2D(colour, at);
          float glow = 1. + pow(max(max(c.r, c.g), c.b), 3.) * 1.6 * w;
          sum += mix(sum / total, c, w) * glow;
          total += glow;
        }
        gl_FragColor = sum / total;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const flat = new THREE.Scene().add(quad), eye = new THREE.Camera();

  // wanted: { strength 0..1, focus: distance to what matters, range: how deep the sharp zone is }
  return function render(scene, camera, wanted) {
    amount += (wanted.strength - amount) * .08;
    if (amount < .03) return renderer.render(scene, camera);
    renderer.getDrawingBufferSize(buffer);
    if (!target || target.width !== buffer.x || target.height !== buffer.y) {
      target?.dispose();
      target = new THREE.WebGLRenderTarget(buffer.x, buffer.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(buffer.x, buffer.y) });
    }
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    const u = material.uniforms;
    u.colour.value = target.texture;
    u.depth.value = target.depthTexture;
    u.texel.value.set(1 / buffer.x, 1 / buffer.y);
    u.near.value = camera.near;
    u.far.value = camera.far;
    u.focus.value = wanted.focus;
    u.range.value = wanted.range;
    u.radius.value = amount * buffer.y * .018;
    renderer.render(flat, eye);
  };
}
