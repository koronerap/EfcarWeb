// Rain on the windows of the cockpit. Drops land on all of them. The wipers
// clear their arcs of the windscreen, which fill up again behind the blades. On
// the side windows the drops run down, and backward as soon as the car is fast.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ease, mix } from '../game/math.js';
import { wiperTurn } from './wipers.js';

const MOST_BLADES = 3;

const vertexShader = `
  varying vec2 vAt;
  void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// The texture coordinates of a pane are metres on the glass.
const fragmentShader = `
  varying vec2 vAt;
  uniform float wet, wiping, wiped, seconds, start, end, reach, fillSeconds, opacity;
  uniform int blades;
  uniform vec2 pivots[${MOST_BLADES}];
  uniform vec4 runs[2]; // The way drops run, how far they got and how many of them do.
  uniform vec3 light;
  float random(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }

  // Seconds since a blade passed here.
  float sinceWiped() {
    float since = 1e3;
    for (int i = 0; i < blades; i++) {
      vec2 from = vAt - pivots[i];
      float away = length(from);
      float share = (start - atan(from.y, from.x)) / (start - end);
      if (away < reach * 0.12 || away > reach || share > 1.0 || share < 0.0) continue;
      float there = acos(1.0 - 2.0 * share) / 6.2831853;
      since = min(since, min(fract(wiped - there), fract(wiped + there)) * seconds);
    }
    return since;
  }

  // Light comes through the lower edge of a drop, which turns the picture over.
  vec2 drops(vec2 at, float size, float density) {
    vec2 cell = floor(at / size);
    float pick = random(cell);
    vec2 middle = vec2(random(cell + 7.3), random(cell + 3.1)) * 0.5 - 0.25;
    float radius = mix(0.1, 0.27, random(cell + 11.7));
    vec2 from = (fract(at / size) - 0.5 - middle) / radius;
    float inside = smoothstep(1.0, 0.7, length(from)) * step(pick, density);
    return vec2(inside, inside * (0.18 + 0.82 * smoothstep(0.1, 0.9, -from.y)));
  }

  // Drops on their way, each with the water it leaves behind.
  vec2 running(vec4 run, float density) {
    vec2 size = vec2(0.013, 0.12);
    float across = dot(vAt, vec2(-run.y, run.x)) / size.x;
    float column = floor(across);
    float along = dot(vAt, run.xy) - run.z * (0.55 + 0.9 * random(vec2(column, 5.0)));
    vec2 cell = vec2(column, floor(along / size.y));
    // Every path wanders a little.
    float middle = 0.5 + 0.2 * sin(along * 60.0 + random(cell) * 6.28);
    float side = abs(fract(across) - middle) * size.x;
    float behind = (0.86 - fract(along / size.y)) * size.y;
    float radius = mix(0.0018, 0.0034, random(cell + 2.7));
    float head = smoothstep(radius, radius * 0.6, length(vec2(side, behind)));
    float tail = smoothstep(radius * 0.55, radius * 0.2, side) * step(0.0, behind) * smoothstep(0.075, 0.0, behind) * 0.55;
    float inside = max(head, tail) * step(random(cell + 9.1), density);
    return vec2(inside, inside * mix(0.45, 1.0, head));
  }

  void main() {
    float fresh = mix(1.0, 1.0 - exp(-sinceWiped() / fillSeconds), wiping);
    float density = wet * fresh;
    vec2 both = max(drops(vAt, 0.0085, density * 0.75), drops(vAt + 0.37, 0.017, density * 0.35));
    both = max(both, max(running(runs[0], density * runs[0].w), running(runs[1], density * runs[1].w)));
    if (both.x < 0.01) discard;
    gl_FragColor = vec4(light * both.y, both.x * opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// `cockpit` has the panes and blades of one vehicle.
export function createGlass(cockpit) {
  const front = cockpit.getObjectByName('paneFront');
  const { pivots, foot, length, start, end } = front.userData;
  const blades = pivots.map((_, i) => cockpit.getObjectByName(`wiper${i}`));
  const meshes = [];
  for (const blade of blades) blade.traverse((object) => object.isMesh && meshes.push(object));

  const shared = { wet: { value: 0 }, wiped: { value: 0 }, seconds: { value: 1 }, fillSeconds: { value: 1 }, opacity: { value: 0 }, light: { value: new THREE.Color() } };
  const createPane = (name, wiperCount, ways) => {
    const pane = cockpit.getObjectByName(name);
    const runs = ways.map(([x, y]) => {
      const size = Math.hypot(x, y);
      return new THREE.Vector4(x / size, y / size, 0, 0);
    });
    pane.material = new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        wiping: { value: 0 },
        blades: { value: wiperCount },
        pivots: { value: Array.from({ length: MOST_BLADES }, (_, i) => new THREE.Vector2(pivots[i] ?? 0, foot)) },
        start: { value: start },
        end: { value: end },
        reach: { value: length },
        runs: { value: runs },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader,
      fragmentShader,
    });
    pane.renderOrder = 1;
    return { pane, runs, uniforms: pane.material.uniforms };
  };
  // Texture coordinates: across and up on the windscreen, ahead and up at the sides.
  const windscreen = createPane('paneFront', pivots.length, [[0, -1], [0, 1]]);
  const { slant } = data.cockpit.rain;
  const sides = ['paneLeft', 'paneRight'].map((name) => createPane(name, 0, [[0, -1], [-1, -slant]]));
  const panes = [windscreen, ...sides];
  let wiped = 0;

  return {
    panes,
    // An open car has no side windows.
    update(rain, speed, light, open, dt) {
      const { rain: tuning } = data.cockpit;
      const { seconds } = data.story.wipers;
      const raining = rain > tuning.startsAt;
      // The wipers finish their way when the rain ends.
      if (raining || wiperTurn(wiped) > 0.004) wiped += dt;
      else wiped = 0;
      shared.wet.value = ease(shared.wet.value, raining ? 0.35 + 0.65 * rain : 0, 1 / tuning.wetSeconds, dt);
      shared.wiped.value = (wiped / seconds) % 1;
      shared.seconds.value = seconds;
      shared.fillSeconds.value = tuning.fillSeconds;
      shared.opacity.value = tuning.opacity;
      shared.light.value.copy(light);
      windscreen.uniforms.wiping.value = ease(windscreen.uniforms.wiping.value, wiped > 0 ? 1 : 0, 4, dt);
      // The wind takes over from the weight of the drops.
      const wind = Math.min(1, Math.abs(speed) / tuning.windSpeed);
      for (const { runs: [down, blown] } of panes) {
        down.z += tuning.fallRate * dt;
        blown.z += tuning.fallRate * mix(1, tuning.windRate, wind) * dt;
        down.w = tuning.running * (1 - wind);
        blown.w = tuning.running * wind;
      }
      for (const { pane } of panes) pane.visible = shared.wet.value > 0.01;
      if (open) for (const { pane } of sides) pane.visible = false;

      // Every step of the blades is a shape of its own.
      const turn = wiperTurn(wiped);
      for (const { morphTargetInfluences: shapes } of meshes) {
        const at = turn * shapes.length;
        shapes.fill(0);
        const step = Math.min(shapes.length - 1, Math.floor(at));
        shapes[step] = at - step;
        if (step) shapes[step - 1] = 1 - (at - step);
      }
    },
  };
}
