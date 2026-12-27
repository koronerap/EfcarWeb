// Shader code for the fronts of houses: plaster that comes off, bricks, the marks of
// rain, and windows with a room behind the glass. Nothing of it needs triangles.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';

// What `part.y` says about a surface that is no window.
export const WALLS = { plaster: -1, brick: -2 };

const number = () => ({ value: 0 });
export const facadeUniforms = {
  brickShare: number(),
  bricks: number(),
  peeling: number(),
  stains: number(),
  relief: number(),
  wallRange: number(),
  roomDepth: number(),
  roomLight: number(),
  curtainShare: number(),
  drawnShare: number(),
  roomRange: number(),
  brickColor: { value: new THREE.Color() },
};

function applyData() {
  const { walls, windows } = data.surfaces;
  const values = { ...walls, wallRange: walls.range, roomDepth: windows.depth, roomLight: windows.light, curtainShare: windows.curtains, drawnShare: windows.drawn, roomRange: windows.range };
  for (const [name, uniform] of Object.entries(facadeUniforms)) if (typeof uniform.value === 'number') uniform.value = values[name];
  facadeUniforms.brickColor.value.set(data.map.colors.brick);
}
applyData();
for (const file of ['surfaces', 'map']) onDataChange(file, applyData);

// `vFace` is the way a wall looks in the world, and in `w` the metres along it.
export const facadeVertex = {
  declare: 'attribute vec4 pane;\nvarying vec4 vPane;\nvarying vec4 vFace;',
  assign: `vPane = pane;
        #ifdef USE_INSTANCING
        vFace.xyz = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
        #else
        vFace.xyz = mat3(modelMatrix) * normal;
        #endif
        vFace.w = abs(normal.x) > abs(normal.z) ? position.z : position.x;`,
};

export const facadeCode = `
varying vec4 vPane;
varying vec4 vFace;
uniform float brickShare, bricks, peeling, stains, relief, wallRange, roomDepth, roomLight, curtainShare, drawnShare, roomRange;
uniform vec3 brickColor;

// Bricks in x: 0 in the joints, 1 on a brick. In y: how dark this brick is.
vec2 brickwork(vec2 at, float blur) {
  vec2 size = vec2(0.34, 0.13);
  vec2 place = at / size;
  place.x += mod(floor(place.y), 2.0) * 0.5;
  vec2 joint = (0.5 - abs(fract(place) - 0.5)) * size;
  return vec2(smoothstep(0.006, 0.014 + blur, min(joint.x, joint.y)), hash(floor(place)));
}

// The colour of a wall. \`height\` is its relief in metres.
vec3 wallAt(vec3 color, float kind, float seed, vec2 at, float blur, out float height) {
  float age = hash(vec2(seed, 7.0));
  float shift = seed * 0.37;
  float near = smoothstep(0.12, 0.03, blur);
  vec2 brick = brickwork(at, blur);
  float body = mix(0.86, brick.x, near);
  float tone = (0.75 + 0.35 * mix(0.5, brick.y, near)) * mix(0.62, 1.0, body);
  float laid = kind < -1.5 || hash(vec2(seed, 3.0)) < brickShare ? 1.0 : 0.0;
  height = body * laid;
  // A painted front keeps its colour, and its bricks show through.
  vec3 result = color * mix(1.0, tone * 1.1, laid * (kind < -1.5 ? 1.0 : bricks * 1.6)) * (kind < -1.5 ? 1.25 : 1.0);
  if (laid < 0.5) {
    float lumps = smoothNoise(at * 0.7 + shift) * 0.55 + smoothNoise(at * 2.3 + shift) * 0.3 + smoothNoise(at * 7.0) * 0.15;
    result *= 0.93 + 0.14 * lumps;
    // Old plaster comes off, mostly near the ground.
    float loose = smoothNoise(at * 0.55 + shift) * 0.8 + smoothNoise(at * 3.1) * 0.15 + smoothNoise(at * 11.0) * 0.05;
    float gone = loose + 0.22 * exp(-at.y * 0.4) - 1.0 + peeling * 0.6 * age;
    float edge = max(0.012, blur);
    float bare = smoothstep(0.0, edge, gone);
    // Dust of the old plaster makes the bricks pale.
    result = mix(result, mix(brickColor, color, 0.45) * tone, bare);
    result *= 1.0 - 0.35 * bare * smoothstep(0.05, 0.0, gone);
    // The trowel left the plaster a little uneven.
    float rough = smoothNoise(at * 5.0 + shift) * 0.7 + smoothNoise(at * 17.0) * 0.3 * near;
    height = mix(1.6 + rough * 0.9 * near, body, bare);
  }
  // Rain runs down in streaks, and splashes dirt onto the foot of the wall.
  float streak = smoothNoise(vec2(at.x * 1.9 + shift, at.y * 0.13)) * 0.6 + smoothNoise(vec2(at.x * 8.0, at.y * 0.4 + shift)) * 0.4;
  result *= 1.0 - stains * (0.4 + 0.6 * age) * smoothstep(0.5, 0.85, streak) * 0.8;
  return result * (1.0 - stains * 0.7 * exp(-max(at.y - 0.3, 0.0) * 1.6) * (0.5 + 0.5 * smoothNoise(at * 1.3)));
}

// The room behind a pane. \`ray\` goes right, up and into the house.
vec3 roomAt(vec4 pane, vec3 ray, float seed, float blur, out float cloth) {
  bool shop = pane.w < 0.0;
  vec2 half_ = abs(pane.zw) * 0.5;
  float depth = roomDepth * (shop ? 1.25 : 1.0);
  float side = half_.x + (shop ? 0.2 : 0.75);
  float top = half_.y + (shop ? 0.1 : 0.35);
  float bottom = -half_.y - (shop ? 0.3 : 0.85);
  vec3 way = vec3(ray.xy, max(ray.z, 0.04));
  way.xy += vec2(lessThan(abs(way.xy), vec2(0.0001))) * 0.0002;
  vec3 reach = vec3((sign(way.x) * side - pane.x) / way.x, ((way.y > 0.0 ? top : bottom) - pane.y) / way.y, depth / way.z);
  float far = min(reach.x, min(reach.y, reach.z));
  vec3 at = vec3(pane.xy, 0.0) + way * far;
  float soft = blur * 1.5 + 0.01;
  vec3 paper = mix(vec3(1.0, 0.86, 0.68), mix(vec3(0.8, 0.95, 0.88), vec3(1.0, 0.78, 0.7), hash(vec2(seed, 11.0))), 0.6 * hash(vec2(seed, 13.0)));
  vec3 color = paper;
  bool back = far == reach.z;
  bool beside = far == reach.x;
  float along = back ? at.x : at.z - depth * 0.5;
  float up = at.y - bottom;
  if (!back && !beside) color = way.y > 0.0 ? vec3(1.0) : vec3(0.42, 0.27, 0.17);
  else if (shop) {
    // Shelves full of goods.
    float row = floor(up / 0.46);
    float level = fract(up / 0.46) * 0.46;
    float wide = 0.13 + 0.2 * hash(vec2(row, seed + 5.0));
    float place = along / wide + hash(vec2(seed, row)) * 9.0;
    // The same goods stand beside each other in groups.
    float kind = hash(vec2(floor(place / 4.0), row + seed));
    float one = hash(vec2(floor(place), row));
    float high = 0.12 + 0.24 * kind + 0.03 * one;
    vec2 inside = vec2(abs(fract(place) - 0.5) * wide - wide * 0.4, level - high);
    float goods = smoothstep(soft, -soft, max(inside.x, inside.y)) * step(0.1, one) * step(hash(vec2(row + 3.0, floor(place / 4.0))), 0.85);
    vec3 tint = kind < 0.25 ? vec3(0.75, 0.22, 0.15) : kind < 0.5 ? vec3(0.92, 0.7, 0.3) : kind < 0.75 ? vec3(0.25, 0.45, 0.4) : vec3(0.88, 0.82, 0.72);
    float board = smoothstep(0.035 + soft, 0.035, level);
    color = mix(mix(vec3(0.3, 0.2, 0.13), tint * (0.75 + 0.4 * one), goods), vec3(0.72, 0.52, 0.33), board);
    if (up > 2.05) color = paper * 0.8;
  } else if (back) {
    // A cupboard on one side and a picture on the other.
    float turn = hash(vec2(seed, 17.0)) < 0.5 ? -1.0 : 1.0;
    float cupboard = smoothstep(soft, -soft, abs(at.x - turn * side * 0.55) - 0.42) * smoothstep(soft, -soft, up - 1.35 - 0.6 * hash(vec2(seed, 19.0)));
    color = mix(color, vec3(0.4, 0.25, 0.16), cupboard);
    vec2 frame = abs(vec2(at.x + turn * side * 0.45, up - 1.75)) - vec2(0.3, 0.22);
    float picture = max(frame.x, frame.y);
    color = mix(color, vec3(0.28, 0.2, 0.15), smoothstep(soft, -soft, picture));
    color = mix(color, mix(vec3(0.35, 0.55, 0.65), vec3(0.85, 0.6, 0.35), hash(vec2(seed, 23.0))), smoothstep(soft, -soft, picture + 0.05));
  }
  // A lamp hangs from the ceiling and leaves the corners dark.
  vec3 toLamp = at - vec3(0.0, top - 0.45, depth * 0.5);
  color *= 0.16 + 1.15 / (1.0 + dot(toLamp, toLamp) * 0.6);
  // Curtains hang close behind the glass.
  cloth = 0.0;
  if (!shop) {
    vec2 front = pane.xy + way.xy / way.z * 0.1;
    float roll = hash(vec2(seed, 29.0));
    float open = roll < drawnShare ? 0.0 : roll < drawnShare + curtainShare ? 0.62 : 9.0;
    float folds = 0.5 + 0.5 * sin(front.x * 34.0 + sin(front.y * 1.7) * 0.6);
    cloth = smoothstep(-soft, soft, abs(front.x) - open * half_.x - folds * 0.015);
    vec3 dye = mix(vec3(0.95, 0.82, 0.62), mix(vec3(0.85, 0.5, 0.38), vec3(0.6, 0.72, 0.7), step(0.5, hash(vec2(seed, 31.0)))), step(0.45, hash(vec2(seed, 37.0))));
    color = mix(color, dye * (0.62 + 0.25 * mix(0.5, folds, smoothstep(0.08, 0.02, blur))), cloth);
  }
  return color;
}`;

// Runs where the material finds its colour.
export const facadePaint = `
        float bump = 0.0;
        vec3 room = vec3(0.0);
        float glass = 0.0;
        float seen = length(cameraPosition - vTown);
        {
          vec2 onWall = vec2(vFace.w, vAbove);
          vec2 onPane = vPane.xy;
          float wallBlur = fwidth(onWall.x) + fwidth(onWall.y);
          float paneBlur = fwidth(onPane.x) + fwidth(onPane.y);
          float seed = floor(vOwn.a * 997.0);
          if (vPart.y < -0.5 && vPart.y > -2.5 && abs(vFace.y) < 0.5) {
            float share = smoothstep(wallRange, wallRange * 0.6, seen);
            if (share > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, wallAt(diffuseColor.rgb, vPart.y, seed, onWall, wallBlur, bump), share);
            bump *= share;
          } else if (vPart.y > 0.5) {
            vec3 light = diffuseColor.rgb;
            room = light * 0.8;
            glass = 1.0;
            diffuseColor.rgb = vec3(0.025, 0.03, 0.04);
            float share = smoothstep(roomRange, roomRange * 0.6, seen);
            if (share > 0.0 && vPane.z > 0.0 && abs(vFace.y) < 0.5) {
              vec3 inward = -normalize(vFace.xyz);
              vec3 ray = normalize(vTown - cameraPosition);
              float cloth;
              vec3 inside = roomAt(vPane, vec3(dot(ray, vec3(-inward.z, 0.0, inward.x)), ray.y, dot(ray, inward)), floor(vPart.y + 0.5) + seed * 1.7, paneBlur, cloth);
              room = mix(room, light * inside * roomLight, share);
              diffuseColor.rgb = mix(diffuseColor.rgb, inside * 0.16, cloth * share);
            }
          }
        }`;

// Lets the light fall into the joints. Uses `bump` and the distance `seen`.
export const reliefBend = `
        {
          vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
          vec3 r1 = cross(down, normal), r2 = cross(normal, across);
          float turn = dot(across, r1);
          vec2 slope = clamp(vec2(dFdx(bump), dFdy(bump)), -1.0, 1.0) * relief * smoothstep(26.0, 8.0, seen);
          vec3 bent = abs(turn) * normal - sign(turn) * (slope.x * r1 + slope.y * r2);
          if (dot(slope, slope) > 0.0 && dot(bent, bent) > 0.0) normal = normalize(bent);
        }`;
