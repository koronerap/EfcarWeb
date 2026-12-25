// Asphalt with paint, puddles, lamp light and reflections, all drawn by a single
// surface so nothing overlaps the ground. The open lot, the road of a level and
// the town share it. In the town the painted lines are a second surface.
import * as THREE from 'three';
import { lightUniforms, readLight } from '../town/light-map.js';

const DETAIL_TILES = 8; // Asphalt texture repeats per ground tile.
const GROUND_TILES = 14;

function asphaltTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const image = context.createImageData(size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = Math.random();
    const value = 190 + (grain - 0.5) * 70 + (grain > 0.985 ? 40 : 0);
    image.data.set([value, value, value, 255], i);
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const declarations = `
#ifdef ROAD
varying vec2 vRoad; // Lateral distance, distance along the road.
uniform float roadHalf, finishAt, lampSpacing, lampLateral, lampPool, lampRadius;
uniform vec3 lampColor;
#elif defined(TOWN)
${readLight}
#else
varying vec2 vGround;
#endif
varying vec3 vWorld;
uniform vec3 paintColor;
uniform float paintWear, tileSize;
uniform float wet, rain, time, darkening, wetRoughness, puddles, puddleSize, reflectionStrength, reflectionBlur, ripples;
uniform sampler2D reflectionMap;
uniform mat4 reflectionMatrix;

float stripe(float distanceToLine, float halfWidth) {
  float blur = max(fwidth(distanceToLine), 0.004);
  // Lines thinner than a pixel fade instead of shimmering.
  return (1.0 - smoothstep(halfWidth - blur, halfWidth + blur, distanceToLine)) * min(1.0, halfWidth * 2.0 / blur);
}
float hash(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float smoothNoise(vec2 at) {
  vec2 cell = floor(at), f = fract(at);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + 1.0), f.x), f.y);
}
// Expanding ring from one drop per cell.
vec2 ripple(vec2 at, float offset) {
  vec2 cell = floor(at);
  float clock = time * 1.6 + hash(cell + offset) * 7.0;
  float age = fract(clock);
  vec2 center = 0.3 + 0.4 * vec2(hash(cell + floor(clock) + offset), hash(cell.yx - floor(clock) + offset));
  vec2 away = fract(at) - center;
  float radius = length(away);
  float ring = sin((radius - age * 0.3) * 60.0) * smoothstep(0.07, 0.0, abs(radius - age * 0.3));
  return away / max(radius, 0.001) * ring * (1.0 - age);
}`;

const surface = `#include <map_fragment>
#if defined(ROAD) || defined(TOWN)
vec2 tile = vWorld.xz / tileSize;
#else
vec2 tile = vGround / tileSize;
#endif
float broad = texture2D(map, tile * 0.5).r * 0.5 + texture2D(map, tile.yx * 0.25).r * 0.5;
diffuseColor.rgb *= 0.55 + broad * 0.9;
float worn = 1.0 - paintWear * smoothstep(0.35, 0.65, texture2D(map, tile * 3.0).r);
#ifdef ROAD
float edges = stripe(abs(abs(vRoad.x) - roadHalf + 0.35), 0.08);
float middle = stripe(abs(vRoad.x), 0.07) * step(0.55, fract(vRoad.y / 9.0));
vec2 check = floor(vec2(vRoad.x, vRoad.y - finishAt) / 0.75);
float finish = mod(check.x + check.y, 2.0) * step(0.0, check.y) * step(check.y, 2.0) * step(abs(vRoad.x), roadHalf - 0.5);
float paint = max(max(edges, middle * step(1.5, abs(vRoad.y - finishAt - 1.1))), finish);
#elif defined(PAINT)
float paint = 1.0;
#elif defined(TOWN)
float paint = 0.0;
#else
vec2 toLine = abs(fract(tile + 0.5) - 0.5) * tileSize;
vec2 dash = step(0.5, fract(tile.yx * 6.0));
float lines = max(stripe(toLine.x, 0.08) * dash.x, stripe(toLine.y, 0.08) * dash.y);
float paint = max(lines, stripe(abs(length((fract(tile) - 0.5) * tileSize) - tileSize * 0.29), 0.1));
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, paintColor, paint * worn);
#ifdef PAINT
// Worn spots let the asphalt through.
diffuseColor.a = worn;
#endif

// Puddles start in the lowest spots and spread as the ground gets wetter.
float hollow = smoothNoise(vWorld.xz / puddleSize) * 0.7 + smoothNoise(vWorld.xz / puddleSize * 3.1 + 17.0) * 0.3;
float waterline = 1.0 - puddles * wet;
float puddle = smoothstep(waterline, waterline + 0.12, hollow) * step(0.001, wet);
diffuseColor.rgb *= 1.0 - darkening * max(wet * 0.8, puddle);`;

const reflections = `#ifdef ROAD
float lampIndex = floor(vRoad.y / lampSpacing);
float lampSide = mod(lampIndex, 2.0) > 0.5 ? -1.0 : 1.0;
vec2 toLamp = vec2(vRoad.x - lampSide * lampLateral, vRoad.y - (lampIndex + 0.5) * lampSpacing);
float lit = max(0.0, 1.0 - dot(toLamp, toLamp) / (lampRadius * lampRadius));
outgoingLight += diffuseColor.rgb * lampColor * lit * lit * lampPool;
#elif defined(TOWN)
outgoingLight += diffuseColor.rgb * lampsAt(townSpot(vWorld.xz));
#endif
if (wet > 0.0) {
  vec3 toCamera = cameraPosition - vWorld;
  float away = length(toCamera);
  float grazing = pow(1.0 - clamp(dot(toCamera, inverseTransformDirection(normal, viewMatrix)) / away, 0.0, 1.0), 2.0);
  vec4 projected = reflectionMatrix * vec4(vWorld, 1.0);
  vec2 at = projected.xy / projected.w;
  float near = 1.0 / (1.0 + away * 0.12);
  vec2 grain = (vec2(texture2D(map, vMapUv).g, texture2D(map, vMapUv + 0.37).g) - 0.5) * 0.02 * (1.0 - puddle);
  vec2 rings = (ripple(vWorld.xz * 1.7, 0.0) + ripple(vWorld.xz * 2.3 + 5.0, 9.0)) * ripples * rain * smoothstep(22.0, 4.0, away);
  at += (grain + rings) * near;
  // Rough wet asphalt stretches reflections toward the viewer.
  float smear = mix(0.02, 0.003, puddle) * reflectionBlur * 0.5;
  float level = reflectionBlur * mix(1.0, 0.15, puddle);
  vec3 mirrored = vec3(0.0);
  float total = 0.0;
  float jitter = hash(gl_FragCoord.xy) - 0.5; // Breaks up steps between the samples.
  for (int i = -3; i <= 3; i++) {
    float weight = 1.0 - abs(float(i)) * 0.22;
    mirrored += textureLod(reflectionMap, clamp(at + vec2(0.0, (float(i) + jitter) * smear), 0.001, 0.999), level).rgb * weight;
    total += weight;
  }
  float shine = reflectionStrength * mix(wet * 0.7, 1.0, puddle) * (0.1 + 0.9 * grazing);
  outgoingLight = mix(outgoingLight, mirrored / total, clamp(shine, 0.0, 0.95) * step(0.0, projected.w));
}
#include <opaque_fragment>`;

export function createAsphalt(anisotropy, reflection) {
  const map = asphaltTexture();
  map.anisotropy = anisotropy;
  const value = (initial) => ({ value: initial });
  const uniforms = {
    paintColor: value(new THREE.Color()),
    paintWear: value(0),
    tileSize: value(1),
    wet: value(0),
    rain: value(0),
    time: value(0),
    darkening: value(0),
    wetRoughness: value(0),
    puddles: value(0),
    puddleSize: value(1),
    reflectionStrength: value(0),
    reflectionBlur: value(0),
    ripples: value(0),
    reflectionMap: value(reflection.texture),
    reflectionMatrix: value(reflection.matrix),
    roadHalf: value(1),
    finishAt: value(0),
    lampSpacing: value(1),
    lampLateral: value(0),
    lampPool: value(0),
    lampRadius: value(1),
    lampColor: value(new THREE.Color()),
  };

  function createMaterial(kind, defines = {}, options = {}) {
    const isRoad = kind === 'road';
    const material = new THREE.MeshStandardMaterial({ map, ...options });
    material.defines = { ...material.defines, ...defines };
    material.customProgramCacheKey = () => kind;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, lightUniforms);
      // Road texture coordinates come from the world, so both surfaces share one grain.
      const varyings = isRoad ? 'attribute vec2 road;\nvarying vec2 vRoad;' : kind === 'lot' ? 'varying vec2 vGround;' : '';
      const grain = `vMapUv = position.xz * ${(DETAIL_TILES / uniforms.tileSize.value).toFixed(6)};`;
      const assign = kind === 'lot' ? 'vGround = position.xz;' : isRoad ? `vRoad = road;\n${grain}` : grain;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${varyings}\nvarying vec3 vWorld;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${assign}\nvWorld = (modelMatrix * vec4(position, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${declarations}`)
        .replace('#include <map_fragment>', surface)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, wetRoughness, max(wet * 0.7, puddle));')
        .replace('#include <opaque_fragment>', reflections);
    };
    return material;
  }
  const materials = {
    lot: createMaterial('lot'),
    road: createMaterial('road', { ROAD: '' }),
    town: createMaterial('town', { TOWN: '' }),
    paint: createMaterial('paint', { TOWN: '', PAINT: '' }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };

  return {
    materials,
    uniforms,
    applyWorld({ ground }) {
      map.repeat.setScalar(GROUND_TILES * DETAIL_TILES);
      for (const material of Object.values(materials)) {
        material.color.set(ground.asphalt);
        material.roughness = ground.roughness;
      }
      uniforms.paintColor.value.set(ground.paint);
      uniforms.paintWear.value = ground.paintWear;
      uniforms.tileSize.value = ground.tileSize;
    },
    applyAtmosphere({ wet }) {
      uniforms.darkening.value = wet.darkening;
      uniforms.wetRoughness.value = wet.roughness;
      uniforms.puddles.value = wet.puddles;
      uniforms.puddleSize.value = wet.puddleSize;
      uniforms.reflectionStrength.value = wet.reflection;
      uniforms.reflectionBlur.value = wet.blur;
      uniforms.ripples.value = wet.ripples;
    },
    applyRoad(track, layout, lamp) {
      uniforms.roadHalf.value = track.width / 2;
      uniforms.finishAt.value = track.finish;
      uniforms.lampSpacing.value = layout.spacing;
      uniforms.lampLateral.value = layout.lateral;
      uniforms.lampPool.value = lamp.pool;
      uniforms.lampRadius.value = lamp.poolRadius;
      uniforms.lampColor.value.set(lamp.color);
    },
    update(weather, dt) {
      uniforms.wet.value = weather.wet;
      uniforms.rain.value = weather.rain;
      uniforms.time.value = (uniforms.time.value + dt) % 1000;
    },
  };
}

// The endless open lot.
export function createLot(material) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.receiveShadow = true;
  let size;
  return {
    mesh,
    apply({ ground }) {
      const nextSize = ground.tileSize * GROUND_TILES;
      if (nextSize === size) return;
      size = nextSize;
      mesh.geometry.dispose();
      mesh.geometry = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    },
  };
}
