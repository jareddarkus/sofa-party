// Animated sea: rolling waves, moving foam streaks and sun glitter.
import * as THREE from '../vendor/three.module.js';

export function water({ size = 600, y = 0, deep = '#1479b8', shallow = '#3fc4d6', wave = .35, segments = 180 } = {}) {
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, wave: { value: wave }, deep: { value: new THREE.Color(deep) }, shallow: { value: new THREE.Color(shallow) } }]),
    vertexShader: `uniform float time, wave; varying vec3 w; varying float h;
      #include <fog_pars_vertex>
      void main(){
        vec4 p = modelMatrix * vec4(position, 1.);
        h = sin(p.x*.35 + time*1.4) * .5 + sin(p.z*.27 - time*1.1) * .35 + sin((p.x+p.z)*.8 + time*2.3) * .15;
        p.y += h * wave;
        w = p.xyz;
        vec4 mvPosition = viewMatrix * p;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float time; uniform vec3 deep, shallow; varying vec3 w; varying float h;
      #include <fog_pars_fragment>
      void main(){
        float a = sin(w.x*.9 + sin(w.z*.6 + time)*2. + time*.8), b = sin(w.z*1.1 + sin(w.x*.5 - time*.7)*2.);
        float foam = smoothstep(.86, 1., a*b) + smoothstep(.55, 1., h) * .35;
        float glitter = pow(max(0., sin(w.x*2.3 + time*3.) * sin(w.z*2.9 - time*2.6)), 12.);
        vec3 c = mix(deep, shallow, smoothstep(-.8, .9, h) * .8 + .1);
        c += foam * .45 + glitter * .6;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(geometry, material);
  sea.position.y = y;
  sea.frustumCulled = false;
  sea.onBeforeRender = () => { material.uniforms.time.value = performance.now() / 1000 % 1000; };
  return sea;
}
