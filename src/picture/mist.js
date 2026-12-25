// Fog with a body: low patches of mist that lamps, headlights and the moon shine
// through. A ray per pixel walks through the air at half the size of the picture.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { beamUniforms, declareBeams } from '../game/car-lamps.js';
import { mix } from '../game/math.js';
import { settings } from '../settings.js';
import { BRIGHTEST, lightUniforms, readLight } from '../town/light-map.js';
import { common, createPass, depthTools } from './pass.js';

const MOST_STEPS = 32;
const LAMP_HEIGHT = 7; // Metres. Above it the lamps light no mist.

// The heights of the terrain as a texture. A flat world has a single one.
function heightMap(terrain) {
  const { across = 1, heights = [0] } = terrain ?? {};
  const texture = new THREE.DataTexture(Uint16Array.from(heights, (y) => THREE.DataUtils.toHalfFloat(y)), across, heights.length / across, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createMist(renderer, shared) {
  const options = { type: THREE.HalfFloatType, depthBuffer: false };
  const [raw, smooth] = [new THREE.WebGLRenderTarget(1, 1, options), new THREE.WebGLRenderTarget(1, 1, options)];
  const texel = { value: new THREE.Vector2() };
  const value = (initial) => ({ value: initial });
  const uniforms = {
    ...shared,
    ...lightUniforms,
    steps: value(0),
    range: value(1),
    clearWithin: value(0),
    density: value(0),
    height: value(1),
    patches: value(0),
    patchSize: value(1),
    drift: value(new THREE.Vector2()),
    toWorld: value(new THREE.Matrix4()),
    heights: value(heightMap()),
    heightArea: value(new THREE.Vector4(0, 0, 1, 1)),
    inTown: value(0),
    air: value(new THREE.Color()),
    moonLight: value(new THREE.Color()),
    moonShadow: value(null),
    moonMatrix: value([new THREE.Matrix4(), new THREE.Matrix4()]),
    moonNear: value(0),
    moonFar: value(0),
    lampShare: value(0),
    ...beamUniforms,
    beamLight: value(new THREE.Color()),
  };
  const walk = createPass(
    renderer,
    uniforms,
    `${common}\n${depthTools}\n${readLight}\n${declareBeams}
    uniform int steps;
    uniform float range, clearWithin, density, height, patches, patchSize, inTown, moonNear, moonFar, lampShare;
    uniform vec2 drift; uniform mat4 toWorld; uniform sampler2D heights; uniform vec4 heightArea;
    uniform vec3 air, moonLight, beamLight;
    #ifdef MOON_SHADOW
    uniform sampler2DShadow moonShadow; uniform mat4 moonMatrix[2];
    #endif
    float hash(vec2 cell) { vec3 p = fract(vec3(cell.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
    float noise(vec2 at) {
      vec2 cell = floor(at), f = fract(at);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + 1.0), f.x), f.y);
    }
    float moonAt(vec3 place, float metres) {
      float seen = 1.0;
      #ifdef MOON_SHADOW
      vec3 at = (moonMatrix[metres < moonNear ? 0 : 1] * vec4(place, 1.0)).xyz;
      seen = metres < moonFar ? textureLod(moonShadow, at, 0.0) : 1.0;
      #endif
      return seen;
    }
    void main() {
      vec3 ray = vec3((vUv * 2.0 - 1.0) * lens.zw, -1.0);
      float longer = length(ray);
      vec3 way = mat3(toWorld) * ray;
      vec3 from = toWorld[3].xyz;
      float last = min(metresAt(vUv), range);
      float jitter = steadyNoise(gl_FragCoord.xy);
      vec3 light = vec3(0.0);
      float clear = 1.0;
      float before = 0.0;
      for (int i = 0; i < ${MOST_STEPS}; i++) {
        if (i >= steps) break;
        // Short steps near the camera, long ones far away.
        float share = (float(i) + 1.0) / float(steps);
        float end = last * share * share;
        float metres = mix(before, end, jitter);
        vec3 place = from + way * metres;
        float above = place.y - textureLod(heights, (place.xz - heightArea.xy) / heightArea.zw, 0.0).r;
        float lump = noise((place.xz + drift) / patchSize) * 0.65 + noise((place.xz - drift * 0.6) / patchSize * 2.7 + above * 0.15) * 0.35;
        float thick = density * exp(-max(above, 0.0) / height) * mix(1.0, smoothstep(0.25, 0.8, lump) * 1.8, patches) * smoothstep(0.0, clearWithin, metres);
        vec3 lit = air + moonLight * moonAt(place, metres);
        // The pool under a lamp narrows up to the lamp, which makes a cone.
        vec4 spot = townSpot(place.xz);
        float pool = max(spot.r, max(spot.g, spot.b));
        pool = min(1.0, pool * pool * ${BRIGHTEST.toFixed(1)});
        float up = clamp(above / ${LAMP_HEIGHT.toFixed(1)}, 0.0, 1.0);
        lit += lampsAt(spot) * inTown * lampShare * pow(pool, 0.4 + 2.6 * up) * smoothstep(1.12, 0.94, above / ${LAMP_HEIGHT.toFixed(1)});
        lit += beamLight * beamsAt(place);
        float through = exp(-thick * (end - before) * longer);
        light += clear * (1.0 - through) * lit;
        clear *= through;
        before = end;
      }
      gl_FragColor = vec4(light, clear);
    }`,
  );
  const soften = createPass(
    renderer,
    { ...shared, texel, picture: { value: raw.texture } },
    `${depthTools}
    uniform vec2 texel; uniform sampler2D picture;
    void main() {
      float metres = metresAt(vUv);
      vec4 sum = vec4(0.0);
      float total = 0.0;
      for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
        vec2 uv = vUv + (vec2(x, y) + 0.5) * texel;
        float weight = max(0.001, 1.0 - abs(metresAt(uv) - metres) / (0.1 * metres + 0.2));
        sum += textureLod(picture, uv, 0.0) * weight;
        total += weight;
      }
      gl_FragColor = sum / total;
    }`,
  );
  let known;

  return {
    texture: smooth.texture,
    get on() {
      return settings.graphics.mist > 0 && data.effects.mist.density > 0;
    },
    // `scenery` tells what shines: { terrain, moon, fog, storm }.
    draw(width, height, camera, { terrain, moon, fog, storm }, dt) {
      const { mist } = data.effects;
      if (terrain !== known) {
        known = terrain;
        uniforms.heights.value.dispose();
        uniforms.heights.value = heightMap(terrain);
        const { cell = 1, x0 = 0, z0 = 0, across = 1, heights: { length } = [0] } = terrain ?? {};
        uniforms.heightArea.value.set(x0 - cell / 2, z0 - cell / 2, across * cell, (length / across) * cell);
        uniforms.inTown.value = terrain ? 1 : 0;
      }
      raw.setSize(width, height);
      smooth.setSize(width, height);
      texel.value.set(1 / width, 1 / height);
      uniforms.steps.value = Math.min(MOST_STEPS, Math.round(settings.graphics.mist));
      uniforms.range.value = mist.range;
      uniforms.clearWithin.value = Math.max(0.01, mist.clearWithin);
      uniforms.density.value = mix(mist.density, mist.stormDensity, storm);
      uniforms.height.value = mist.height;
      uniforms.patches.value = mist.patches;
      uniforms.patchSize.value = mist.patchSize;
      uniforms.drift.value.x = (uniforms.drift.value.x + mist.wind * dt) % 1e4;
      uniforms.drift.value.y = uniforms.drift.value.x * 0.4;
      uniforms.toWorld.value.copy(camera.matrixWorld);
      uniforms.air.value.copy(fog.color);
      uniforms.moonLight.value.copy(moon.color).multiplyScalar(moon.intensity * mist.moon);
      uniforms.lampShare.value = mist.lamps;
      uniforms.beamLight.value.set(data.car.colors.headlight).multiplyScalar(mist.headlights);

      const { shadow } = moon;
      const shadowed = moon.castShadow && Boolean(shadow.map);
      if (shadowed !== 'MOON_SHADOW' in walk.material.defines) {
        if (shadowed) walk.material.defines.MOON_SHADOW = '';
        else delete walk.material.defines.MOON_SHADOW;
        walk.material.needsUpdate = true;
      }
      uniforms.moonShadow.value = shadowed ? shadow.map.depthTexture : null;
      if (shadowed) {
        uniforms.moonMatrix.value = [shadow.getMatrix(0), shadow.getMatrix(1)];
        // Metres in front of the camera up to which each of the two shadow maps counts.
        [uniforms.moonNear.value, uniforms.moonFar.value] = shadow._cascadeData.map(({ y }) => y);
      }
      walk.draw(raw);
      soften.draw(smooth);
    },
  };
}
