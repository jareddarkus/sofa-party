// The finishing pass: soft violet shade wherever things meet (ambient occlusion), and depth of field, so whatever
// the camera is looking at stays crisp while the rest melts into soft round bokeh.
import * as THREE from '../vendor/three.module.js';

export function depthOfField(renderer) {
  const buffer = new THREE.Vector2();
  const targets = new Map();                                       // one per picture size (split screen has its own)
  let amount = 0;
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { colour: { value: null }, depth: { value: null }, texel: { value: new THREE.Vector2() }, near: { value: .1 }, far: { value: 300 }, lens: { value: 1000 }, focus: { value: 14 }, range: { value: 4 }, radius: { value: 0 } },
    vertexShader: 'varying vec2 uvs; void main(){ uvs = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D colour, depth; uniform vec2 texel; uniform float near, far, lens, focus, range, radius; varying vec2 uvs;
      float away(vec2 at){ float z = (near * far) / (far - texture2D(depth, at).x * (far - near)); return z; }
      float blur(float z){ return clamp((abs(z - focus) - range) / (focus * .55), 0., 1.); }
      // how shut in this spot is: nearer things on both sides of it. A flat floor or wall gives exactly nothing.
      float shade(float z){
        if (z > 90.) return 0.;
        float reach = clamp(lens * .75 / z, 3., 70.), turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 3.1416, sum = 0.;
        for (int i = 0; i < 12; i++) {
          float a = float(i) * .5236 * 2.39996 + turn, r = reach * (.2 + .8 * fract(float(i) * .618));
          vec2 step = vec2(cos(a), sin(a)) * r * texel;
          float d = z - 2. / (1. / away(uvs + step) + 1. / away(uvs - step));
          sum += smoothstep(.015, .3, d) * (1. - smoothstep(.9, 2.2, d));
        }
        return clamp(sum / 12. * 2.1, 0., 1.) * (1. - smoothstep(45., 90., z));
      }
      void main(){
        float z = away(uvs), mine = blur(z) * radius;
        vec4 sum = texture2D(colour, uvs);
        float total = 1.;
        // a golden-angle spiral fills the lens evenly; bright points weigh more, which draws the round highlights
        float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * .7;
        for (int i = 1; i < 64 && radius > .5; i++) {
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
        gl_FragColor.rgb *= mix(vec3(1.), vec3(.5, .4, .72), shade(z) * clamp(1. - mine / 6., 0., 1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const flat = new THREE.Scene().add(quad), eye = new THREE.Camera();

  // wanted: { strength 0..1, focus: distance to what matters, range: how deep the sharp zone is }
  // part: [width, height] in page pixels when drawing one window of a split screen (it is not blurred)
  return function render(scene, camera, wanted, part) {
    if (!part) amount += (wanted.strength - amount) * .08;
    if (part) buffer.set(...part).multiplyScalar(renderer.getPixelRatio()).floor();
    else renderer.getDrawingBufferSize(buffer);
    const key = buffer.x + 'x' + buffer.y;
    let target = targets.get(key);
    if (!target) {
      if (targets.size > 5) { for (const old of targets.values()) old.dispose(); targets.clear(); }
      target = new THREE.WebGLRenderTarget(buffer.x, buffer.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(buffer.x, buffer.y) });
      targets.set(key, target);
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
    u.lens.value = buffer.y * .5 * camera.projectionMatrix.elements[5];
    u.focus.value = wanted.focus;
    u.range.value = wanted.range;
    u.radius.value = !part && amount >= .03 ? amount * buffer.y * .018 : 0;
    renderer.render(flat, eye);
  };
}
