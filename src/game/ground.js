// Asphalt with paint, puddles, lamp light and reflections, all drawn by a single
// surface so nothing overlaps the ground. The open lot and the town share it. In the
// town the painted lines are a second surface.
import * as THREE from 'three';
import { CLOSEST, falloffCode, lightUniforms, readLamps, readLight, readSoft, readTable } from '../town/light-map.js';
import { SQUARE, roadMarks } from '../town/road-marks.js';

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
#ifdef TOWN
${readLight}
${readLamps}
${readSoft}
${readTable}
${falloffCode}
uniform float lampShine, lampRoughness;
#else
varying vec2 vGround;
#endif
varying vec3 vWorld;
uniform vec3 paintColor;
uniform float paintWear, tileSize;
// How damp the road is without any rain. Only the rain makes puddles.
uniform float damp, dampRoughness, dampStretch, dampReflection;
uniform float beamGrain;
uniform float wet, rain, time, darkening, wetRoughness, puddles, puddleSize, reflectionStrength, reflectionBlur, ripples;
uniform sampler2D reflectionMap;
uniform float reflectionCoarser;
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
#ifdef TOWN
uniform sampler2D marks;
uniform vec4 marksArea;
uniform float cracks, patchTone, coverRadius;
uniform vec3 coverColor;

// How open the asphalt is, from 0 to 1: long wandering cracks, and nets of short ones
// where it is worn out.
float cracksAt(vec2 at, float blur) {
  float worn = smoothNoise(at * 0.09 + 31.0);
  vec2 bent = at + (vec2(smoothNoise(at * 1.7), smoothNoise(at * 1.7 + 9.0)) - 0.5) * 0.7;
  float level = smoothNoise(bent * 0.16 + 3.0) * 0.8 + smoothNoise(bent * 0.55) * 0.2;
  float slope = max(length(vec2(dFdx(level), dFdy(level))) / max(blur, 0.0001), 0.02);
  float line = abs(level - 0.5) / slope;
  float width = 0.009 + 0.012 * smoothNoise(at * 3.0);
  float open = (1.0 - smoothstep(width, width + blur, line)) * min(1.0, width * 2.0 / blur) * smoothstep(0.35, 0.6, smoothNoise(at * 0.21 + 50.0));
  float tired = smoothstep(1.0 - cracks * 0.45, 1.1 - cracks * 0.35, worn);
  if (tired > 0.0) {
    vec2 cell = floor(at / 0.3), inside = fract(at / 0.3);
    float first = 8.0, second = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 next = vec2(x, y);
      vec2 away = next + vec2(hash(cell + next), hash(cell + next + 57.0)) - inside;
      float metres = dot(away, away);
      if (metres < first) { second = first; first = metres; } else second = min(second, metres);
    }
    float gap = (sqrt(second) - sqrt(first)) * 0.15;
    open = max(open, (1.0 - smoothstep(0.002, 0.008 + blur, gap)) * tired * 0.75 * min(1.0, 0.02 / blur));
  }
  return open;
}
#endif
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
#ifdef TOWN
vec2 tile = vWorld.xz / tileSize;
#else
vec2 tile = vGround / tileSize;
#endif
float broad = texture2D(map, tile * 0.5).r * 0.5 + texture2D(map, tile.yx * 0.25).r * 0.5;
diffuseColor.rgb *= 0.55 + broad * 0.9;
float worn = 1.0 - paintWear * smoothstep(0.35, 0.65, texture2D(map, tile * 3.0).r);
#ifdef PAINT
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

float iron = 0.0;
#ifdef TOWN
{
  float seen = length(cameraPosition - vWorld);
  float blur = max(length(vec2(length(dFdx(vWorld.xz)), length(dFdy(vWorld.xz)))) * 0.7, 0.002);
  float near = smoothstep(42.0, 22.0, seen);
  float whole = 1.0; // Neither mended nor covered.
  #ifndef PAINT
  vec2 square = (vWorld.xz - marksArea.xy) / SQUARE;
  if (seen < 90.0 && all(greaterThanEqual(square, vec2(0.0))) && all(lessThan(square, marksArea.zw))) {
    vec2 inside = fract(square) * SQUARE;
    ivec2 at = ivec2(square);
    vec4 cover = texelFetch(marks, at, 0);
    vec4 mended = texelFetch(marks, at + ivec2(0, int(marksArea.w)), 0);
    if (mended.w > 0.0) {
      float turn = floor(mended.z / 10.0) / 50.0;
      vec2 away = inside - mended.xy;
      vec2 place = vec2(away.x * sin(turn) + away.y * cos(turn), away.x * cos(turn) - away.y * sin(turn));
      place += (vec2(smoothNoise(vWorld.xz * 5.0), smoothNoise(vWorld.xz * 5.0 + 40.0)) - 0.5) * 0.05;
      vec2 edge = abs(place) - vec2(mod(mended.z, 10.0), mended.w);
      float outside = max(edge.x, edge.y);
      float patched = smoothstep(blur, -blur, outside);
      // Sealed with a line of tar.
      float seam = (1.0 - smoothstep(0.02, 0.03 + blur, abs(outside))) * min(1.0, 0.05 / blur);
      diffuseColor.rgb *= mix(1.0, patchTone, patched) * (1.0 - 0.45 * seam);
      whole -= patched;
    }
    if (cover.w > 0.0) {
      vec2 away = inside - cover.xy;
      float middle = length(away);
      if (middle < coverRadius * 1.4) {
        vec2 place = vec2(away.x * cos(cover.z) - away.y * sin(cover.z), away.x * sin(cover.z) + away.y * cos(cover.z));
        iron = smoothstep(blur, -blur, middle - coverRadius * 1.16);
        float rib = 0.10 * coverRadius / 0.36;
        vec2 cell = abs(fract(place / rib) - 0.5);
        float raised = smoothstep(0.36, 0.3, max(cell.x, cell.y)) * smoothstep(coverRadius * 0.86, coverRadius * 0.82, middle);
        float gap = 1.0 - smoothstep(0.008, 0.012 + blur, abs(middle - coverRadius));
        float rim = 1.0 - smoothstep(0.012, 0.02 + blur, abs(middle - coverRadius * 1.16));
        float detail = smoothstep(0.06, 0.02, blur);
        vec3 metal = coverColor * mix(0.85, 0.62 + 0.5 * raised + 0.25 * step(coverRadius, middle), detail) * (1.0 - 0.75 * gap * detail);
        diffuseColor.rgb = mix(diffuseColor.rgb, metal, iron) * (1.0 - 0.5 * rim);
        whole = min(whole, 1.0 - iron);
      }
    }
  }
  #endif
  if (near > 0.0 && cracks > 0.0) {
    float open = cracksAt(vWorld.xz, blur) * near * max(whole, 0.0);
    #ifdef PAINT
    diffuseColor.a *= 1.0 - open * 0.85;
    #else
    diffuseColor.rgb *= 1.0 - open * 0.62;
    #endif
  }
}
#endif

// Puddles start in the lowest spots and spread as the ground gets wetter.
float hollow = smoothNoise(vWorld.xz / puddleSize) * 0.7 + smoothNoise(vWorld.xz / puddleSize * 3.1 + 17.0) * 0.3;
float waterline = 1.0 - puddles * wet;
float puddle = smoothstep(waterline, waterline + 0.12, hollow) * step(0.001, wet);
float moist = max(wet, damp);
diffuseColor.rgb *= 1.0 - darkening * max(moist * 0.8, puddle);`;

// Light that comes in low, as from the headlights, still catches the grains that stand up.
const BY_SPOTS = /(NUM_SPOT_LIGHTS; i \+\+[\s\S]*?RE_Direct\([^;]*;)/;
const lights = THREE.ShaderChunk.lights_fragment_begin.replace(BY_SPOTS, `$1
    reflectedLight.directDiffuse += directLight.color * beamGrain * (1.0 - 0.7 * wet) * pow(1.0 - saturate(dot(geometryNormal, directLight.direction)), 4.0) * BRDF_Lambert(material.diffuseColor);`);

const ambient = `#include <aomap_fragment>
#ifdef TOWN
float skyShare = skyOpen(softAt(vWorld.xz, vec3(0.0)), 0.0);
reflectedLight.indirectDiffuse *= skyShare;
reflectedLight.indirectSpecular *= skyShare;
#endif`;

const reflections = `#ifdef TOWN
{
  float open = lampsOpen(vWorld.xz);
  outgoingLight += diffuseColor.rgb * lampsAt(townSpot(vWorld.xz)) * open;
  outgoingLight += diffuseColor.rgb * lightThrown(softAt(vWorld.xz, vec3(0.0)), 0.0, vec3(0.0, 1.0, 0.0));
  // The lamps nearby glitter on the grains. What is wet mirrors them anyway.
  PhysicalMaterial polished = material;
  polished.roughness = lampRoughness;
  float glitter = lampShine * open * (1.0 - 0.7 * wet) * (0.4 + 1.2 * texture2D(map, vMapUv).g) * lampStrength;
  for (int i = 0; i < ${CLOSEST}; i++) {
    vec4 place, light;
    if (!lampAt(vWorld.xz, i, place, light)) break;
    vec3 toLamp = normalize((viewMatrix * vec4(place.xyz - vWorld, 0.0)).xyz);
    float arrives = lampFalloff(length(place.xz - vWorld.xz), place.w, light.w);
    outgoingLight += light.rgb * arrives * glitter * PI * BRDF_GGX(toLamp, normalize(vViewPosition), normal, polished);
  }
}
#endif
if (moist > 0.0) {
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
  float rough = mix(dampStretch, 1.0, smoothstep(damp, 1.0, wet));
  float smear = mix(0.02 * rough, 0.003, puddle) * reflectionBlur * 0.5;
  float level = max(reflectionBlur * mix(1.0, 0.15, puddle) - reflectionCoarser, 0.0);
  vec3 mirrored = vec3(0.0);
  float total = 0.0;
  float jitter = hash(gl_FragCoord.xy) - 0.5; // Breaks up steps between the samples.
  for (int i = -3; i <= 3; i++) {
    float weight = 1.0 - abs(float(i)) * 0.22;
    mirrored += textureLod(reflectionMap, clamp(at + vec2(0.0, (float(i) + jitter) * smear), 0.001, 0.999), level).rgb * weight;
    total += weight;
  }
  float shine = reflectionStrength * mix(max(wet * 0.7, damp * dampReflection), 1.0, puddle) * (0.1 + 0.9 * grazing);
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
    damp: value(0),
    dampRoughness: value(1),
    dampStretch: value(1),
    dampReflection: value(0),
    beamGrain: value(0),
    puddles: value(0),
    puddleSize: value(1),
    reflectionStrength: value(0),
    reflectionBlur: value(0),
    ripples: value(0),
    reflectionMap: value(reflection.texture),
    reflectionMatrix: value(reflection.matrix),
    reflectionCoarser: reflection.coarser,
    cracks: value(0),
    patchTone: value(1),
    coverRadius: value(0.36),
    coverColor: value(new THREE.Color()),
    lampShine: value(0),
    lampRoughness: value(1),
    ...roadMarks,
  };

  function createMaterial(kind, defines = {}, options = {}) {
    const material = new THREE.MeshStandardMaterial({ map, ...options });
    material.defines = { ...material.defines, SQUARE: SQUARE.toFixed(1), ...defines };
    material.customProgramCacheKey = () => kind;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, lightUniforms);
      // Road texture coordinates come from the world, so both surfaces share one grain.
      const varyings = kind === 'lot' ? 'varying vec2 vGround;' : '';
      const grain = `vMapUv = position.xz * ${(DETAIL_TILES / uniforms.tileSize.value).toFixed(6)};`;
      const assign = kind === 'lot' ? 'vGround = position.xz;' : grain;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${varyings}\nvarying vec3 vWorld;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${assign}\nvWorld = (modelMatrix * vec4(position, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${declarations}`)
        .replace('#include <map_fragment>', surface)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.5, iron), dampRoughness, damp);\nroughnessFactor = mix(roughnessFactor, wetRoughness, max(wet * 0.7, puddle));')
        .replace('#include <lights_fragment_begin>', lights)
        .replace('#include <aomap_fragment>', ambient)
        .replace('#include <opaque_fragment>', reflections);
    };
    return material;
  }
  const materials = {
    lot: createMaterial('lot'),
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
    applySurfaces({ asphalt }) {
      for (const name of ['cracks', 'patchTone', 'coverRadius', 'lampShine', 'lampRoughness']) uniforms[name].value = asphalt[name];
      uniforms.coverColor.value.set(asphalt.coverColor);
    },
    applyCar({ headlight }) {
      uniforms.beamGrain.value = headlight.onRoad;
    },
    applyAtmosphere({ wet, damp }) {
      uniforms.damp.value = damp.amount;
      uniforms.dampRoughness.value = damp.roughness;
      uniforms.dampStretch.value = damp.stretch;
      uniforms.dampReflection.value = damp.reflection;
      uniforms.darkening.value = wet.darkening;
      uniforms.wetRoughness.value = wet.roughness;
      uniforms.puddles.value = wet.puddles;
      uniforms.puddleSize.value = wet.puddleSize;
      uniforms.reflectionStrength.value = wet.reflection;
      uniforms.reflectionBlur.value = wet.blur;
      uniforms.ripples.value = wet.ripples;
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
