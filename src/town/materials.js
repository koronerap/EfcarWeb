// The materials of everything in the town except its asphalt.
import * as THREE from 'three';
import { addRim } from '../picture/rim.js';
import { causticUniforms, caustics } from './caustics.js';
import { facadeBend, facadeCode, facadePaint, facadeUniforms, facadeVertex } from './facades.js';
import { signalUniforms } from './kit.js';
import { SHORE_RANGE, lightUniforms, readLamps, readLight, readSoft } from './light-map.js';

export const hash = `
float hash(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}`;

const noise = `${hash}
float smoothNoise(vec2 at) {
  vec2 cell = floor(at), f = fract(at);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + 1.0), f.x), f.y);
}
// Slabs with joints. The joints fade out before they become too thin to draw.
float slabs(vec2 at, vec2 size, float shift) {
  vec2 place = at / size;
  place.x += floor(place.y) * shift;
  vec2 joint = (0.5 - abs(fract(place) - 0.5)) * size;
  float blur = max(fwidth(at.x) + fwidth(at.y), 0.004);
  float line = 1.0 - smoothstep(0.012, 0.012 + blur, min(joint.x, joint.y));
  float tone = hash(floor(place)) - 0.5;
  float far = smoothstep(0.6, 0.15, blur);
  return (1.0 - line * 0.4 * far) * (1.0 + tone * 0.16 * far);
}`;

// Adds the lamp light, and lets a material change its own colour in `paint`.
function lit(material, wetness, { key, vertex = '', assign = '', declare = '', paint = '', bend = '', uniforms = {}, glow = '', rough = '' }) {
  material.customProgramCacheKey = () => `town ${key}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lightUniforms, uniforms, { wet: wetness });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTown;\nvarying float vAbove;\n${vertex}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vTown = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        vAbove = vTown.y - instanceMatrix[3].y;
        #else
        vTown = (modelMatrix * vec4(position, 1.0)).xyz;
        vAbove = 0.0;
        #endif
        ${assign}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTown;\nvarying float vAbove; // Metres above the ground.\nuniform float wet;\n${readLight}\n${readLamps}\n${readSoft}\n${noise}\n${declare}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec4 spot = townSpot(vTown.xz);\n${paint}\ndiffuseColor.rgb *= 1.0 - wet * 0.3;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bend}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - wet * 0.45;\n${rough}`)
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        vec3 facing = inverseTransformDirection(normal, viewMatrix);
        vec4 soft = softAt(vTown.xz, facing);
        float skyShare = skyOpen(soft, vAbove);
        reflectedLight.indirectDiffuse *= skyShare;
        reflectedLight.indirectSpecular *= skyShare;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `        // What is in the shadow counts a little before the face, where its light comes from.
        outgoingLight += diffuseColor.rgb * lampsAt(spot) * lampsOpen(vTown.xz + facing.xz * 1.2) * lampsFacing(vTown.xz, vAbove, facing);
        outgoingLight += diffuseColor.rgb * lightThrown(soft, vAbove, facing);
        ${glow}
        #include <opaque_fragment>`,
      );
  };
  return material;
}

// How wild the ground is: 1 beside a canyon road, and below 0 on the yards of the industry.
const WILD = { vertex: 'attribute float wild;\nvarying float vWild;', assign: 'vWild = wild;', declare: 'varying float vWild;' };

const standard = (options) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...options });

export function createTownMaterials(wetness, map) {
  const color = (name) => ({ value: new THREE.Color(map.ground[name]) });
  return {
    pavement: lit(standard(), wetness, {
      key: 'pavement',
      ...WILD,
      declare: `uniform vec3 slab, gravel;\n${WILD.declare}`,
      uniforms: { slab: color('slab'), gravel: color('gravel') },
      paint: `
        vec3 loose = gravel * (0.7 + 0.35 * smoothNoise(vTown.xz * 1.1) + 0.35 * smoothNoise(vTown.xz * 9.0));
        diffuseColor.rgb = mix(slab * slabs(vTown.xz, vec2(0.8, 0.8), 0.5), loose, step(0.5, vWild));`,
    }),
    // Grass, and a paved promenade along the sea.
    land: lit(standard(), wetness, {
      key: 'land',
      ...WILD,
      declare: `uniform vec3 grass, promenade, stone, rock, gravel, yard;\nuniform float walk;\n${WILD.declare}`,
      uniforms: { grass: color('grass'), promenade: color('promenade'), stone: color('stone'), rock: { value: new THREE.Color(map.colors.cliff) }, gravel: color('gravel'), yard: color('yard'), walk: { value: map.promenade } },
      paint: `
        float sea = spot.a * ${SHORE_RANGE.toFixed(1)};
        float blur = max(fwidth(sea), 0.02);
        vec3 lawn = grass * (0.72 + 0.4 * smoothNoise(vTown.xz * 0.35) + 0.22 * smoothNoise(vTown.xz * 2.6));
        // Yards are gravel with old slabs of concrete, dark spots of oil and some weeds.
        float lumps = smoothNoise(vTown.xz * 0.09 + 5.0) * 0.7 + smoothNoise(vTown.xz * 0.6) * 0.3;
        vec3 stones = mix(gravel, yard, 0.55) * (0.66 + 0.3 * smoothNoise(vTown.xz * 1.1) + 0.3 * smoothNoise(vTown.xz * 9.0));
        vec3 plates = yard * slabs(vTown.xz, vec2(3.2, 3.2), 0.0) * (0.85 + 0.2 * smoothNoise(vTown.xz * 0.5));
        vec3 worked = mix(stones, plates, smoothstep(0.5, 0.53, lumps));
        worked *= 1.0 - 0.3 * smoothstep(0.72, 0.9, smoothNoise(vTown.xz * 0.42 + 31.0));
        float bareness = clamp(-vWild, 0.0, 1.0) * 1.3 - 0.45 * smoothNoise(vTown.xz * 0.5 + 9.0);
        lawn = mix(lawn, worked, smoothstep(0.3, 0.5, bareness));
        vec3 paved = promenade * slabs(vTown.xz, vec2(1.2, 0.4), 0.5);
        float rim = 1.0 - smoothstep(0.35, 0.35 + blur, abs(sea - walk));
        paved = mix(paved, stone * 1.15, max(rim, 1.0 - smoothstep(0.9, 0.9 + blur, sea)));
        diffuseColor.rgb = mix(paved, lawn, smoothstep(walk + 0.35, walk + 0.35 + blur, sea));
        // Steep ground is bare rock in layers, with its edges left sharp.
        vec3 across = normalize(cross(dFdx(vTown), dFdy(vTown)));
        float cliff = smoothstep(0.86, 0.78, abs(across.y));
        float layers = 0.5 + 0.5 * sin(vTown.y * 1.9 + smoothNoise(vTown.xz * 0.12) * 7.0);
        vec3 bare = rock * (0.72 + 0.3 * layers + 0.3 * smoothNoise(vec2(vTown.x + vTown.z, vTown.y * 2.0) * 0.7));
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, mix(diffuseColor.rgb, gravel * 0.75, 0.45), max(vWild, 0.0)), bare, cliff);`,
      bend: 'normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), cliff));',
    }),
    shore: lit(standard({ vertexColors: true, side: THREE.DoubleSide }), wetness, { key: 'shore', declare: caustics, uniforms: causticUniforms, glow: 'outgoingLight += diffuseColor.rgb * causticsBeside(vTown, lampsAt(spot));', paint: 'diffuseColor.rgb *= 0.85 + 0.25 * smoothNoise(vTown.xz * 1.4 + vTown.y);' }),
    rails: lit(standard({ vertexColors: true, roughness: 0.35, metalness: 0.3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), wetness, { key: 'rails' }),
    barrier: lit(standard({ color: map.ground.barrier, flatShading: true, roughness: 0.8 }), wetness, { key: 'barrier' }),
    // `part`: how strongly it glows, a number for windows that are lit by chance or one
    // below 0 for walls and the lamps of traffic lights, and how much of the building's own
    // colour it takes. Traffic lights keep there which of their lamps are on.
    kit: addRim(lit(standard({ vertexColors: true }), wetness, {
      key: 'kit',
      vertex: 'attribute vec3 part;\nattribute vec4 own;\nvarying vec3 vPart;\nvarying vec4 vOwn;\n' + facadeVertex.declare,
      assign: 'vPart = part;\nvOwn = own;\n' + facadeVertex.assign,
      declare: 'varying vec3 vPart;\nvarying vec4 vOwn;\nuniform float litWindows, darkLamp;' + facadeCode + caustics,
      uniforms: { darkLamp: signalUniforms.darkLamp, litWindows: { value: map.litWindows ?? 0.4 }, ...causticUniforms, ...facadeUniforms },
      paint: 'diffuseColor.rgb *= mix(vec3(1.0), vOwn.rgb, vPart.z);\nfloat lamp = vPart.y < -2.5 ? mod(floor((vOwn.r + 0.25) / exp2(-3.0 - floor(vPart.y + 0.5))), 2.0) : 1.0;\ndiffuseColor.rgb *= mix(darkLamp, 1.0, lamp);' + facadePaint,
      bend: facadeBend,
      rough: 'roughnessFactor = mix(roughnessFactor, 0.12, glass);',
      glow: `
        float chance = hash(vec2(floor(vPart.y + 0.5), floor(vOwn.a * 997.0)));
        if (vPart.y > 999.5) chance *= litWindows; // A house that is always open.
        float on = vPart.y < 0.5 ? lamp : step(chance, litWindows) * (0.55 + chance / max(litWindows, 0.01) * 0.6);
        outgoingLight += mix(diffuseColor.rgb, room, glass) * vPart.x * on;
        if (spot.a * ${SHORE_RANGE.toFixed(1)} < 8.0) outgoingLight += diffuseColor.rgb * causticsBeside(vTown, lampsAt(spot));`,
    }), 'town'),
  };
}
