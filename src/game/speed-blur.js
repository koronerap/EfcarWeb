// Streaks the edges of the finished picture outward at high speed. It works on
// a copy of the screen, so the scene keeps its antialiasing and colours.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { vehicle } from './vehicles.js';
import { clamp } from './math.js';
import { createSpring } from './spring.js';

export function createSpeedBlur(renderer) {
  const size = new THREE.Vector2();
  const uniforms = { picture: { value: null }, amount: { value: 0 }, center: { value: new THREE.Vector2() }, clearRadius: { value: 0 }, aspect: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform sampler2D picture; uniform float amount, clearRadius, aspect; uniform vec2 center;
      void main() {
        vec2 outward = vUv - center;
        float away = length(outward * vec2(aspect, 1.0));
        float reach = amount * smoothstep(clearRadius, clearRadius + 0.55, away);
        float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 sum = vec3(0.0);
        for (int i = 0; i < 12; i++) sum += texture2D(picture, vUv - outward * reach * (float(i) + jitter) / 12.0).rgb;
        gl_FragColor = vec4(sum / 12.0, 1.0);
      }`,
  });
  const scene = new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  scene.children[0].frustumCulled = false;
  const camera = new THREE.Camera();
  const strength = createSpring();
  const onScreen = new THREE.Vector3();

  function draw() {
    renderer.getDrawingBufferSize(size);
    const { picture } = uniforms;
    if (picture.value?.image.width !== size.x || picture.value?.image.height !== size.y) {
      picture.value?.dispose();
      picture.value = new THREE.FramebufferTexture(size.x, size.y);
      picture.value.minFilter = picture.value.magFilter = THREE.LinearFilter;
    }
    uniforms.aspect.value = size.x / size.y;
    renderer.copyFramebufferToTexture(picture.value);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = autoClear;
  }

  return {
    draw,
    // Around `focus`, a point of the world, the picture stays clear.
    update(car, view, focus, dt) {
      const { blur } = data.camera;
      const { maxSpeed } = vehicle.driving.engine;
      const fast = clamp((car.speed / maxSpeed - blur.startsAt) / (1 - blur.startsAt), 0, 1);
      strength.step(fast * blur.speed + (car.boosting ? blur.nitro : 0), 6, 1, dt);
      uniforms.amount.value = strength.value;
      uniforms.clearRadius.value = blur.clearRadius;
      onScreen.copy(focus).project(view);
      uniforms.center.value.set(onScreen.x * 0.5 + 0.5, onScreen.y * 0.5 + 0.5);
      if (strength.value > 0.002) draw();
    },
  };
}
