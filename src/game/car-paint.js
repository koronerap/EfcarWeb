// Patterns on the paint and the weave of carbon parts. Both are drawn from the
// place on the car, so they run on from one panel to the next without textures.
import * as THREE from 'three';

const NOWHERE = [99, 99];

function drawOnCar(material, uniforms, declare, draw) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vCar;\n${declare}`).replace('#include <color_fragment>', `#include <color_fragment>\n${draw}`);
  };
  material.customProgramCacheKey = () => draw;
}

// A pattern has a `band` and a `second` one, measured in metres along `way`. `mirror`
// repeats the left side on the right and `soft` blurs the edges. The bands come
// again after every `repeat`, and `wave` bends them by its first number of metres
// over the length of the second. `squares` draws a chessboard inside the bands and
// `spots` leaves only stains of about that size.
// Paint with an `edge` looks different from the side: `hue` turns its colour by
// that share of the colour wheel and `light` mixes in white.
export function addPattern(material) {
  const uniforms = {
    patternColor: { value: new THREE.Color() },
    patternWay: { value: new THREE.Vector3() },
    patternBands: { value: new THREE.Vector4(...NOWHERE, ...NOWHERE) },
    patternSoft: { value: 0 },
    patternMirror: { value: 0 },
    patternRepeat: { value: 0 },
    patternWave: { value: new THREE.Vector2(0, 1) },
    patternSquares: { value: 0 },
    patternSpots: { value: 0 },
    paintEdge: { value: new THREE.Vector2() },
  };
  drawOnCar(
    material,
    uniforms,
    `uniform vec3 patternColor; uniform vec3 patternWay; uniform vec4 patternBands; uniform float patternSoft; uniform float patternMirror;
    uniform float patternRepeat; uniform vec2 patternWave; uniform float patternSquares; uniform float patternSpots; uniform vec2 paintEdge;
    float stain(vec3 p) {
      vec3 cell = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      float sum = 0.0;
      for (int i = 0; i < 8; i++) {
        vec3 corner = vec3(i & 1, (i >> 1) & 1, i >> 2);
        vec3 share = mix(1.0 - f, f, corner);
        sum += share.x * share.y * share.z * fract(sin(dot(cell + corner, vec3(12.99, 78.23, 37.72))) * 4375.85);
      }
      return sum;
    }
    float square(vec3 p, float size) {
      // Which of the three faces of the car is seen, so the squares stay square.
      vec3 facing = abs(cross(dFdx(p), dFdy(p)));
      vec2 plane = facing.y >= max(facing.x, facing.z) ? p.xz : facing.x >= facing.z ? p.zy : p.xy;
      vec2 wide = max(fwidth(plane) / size, 0.0001);
      vec2 saw = abs(fract(plane / size * 0.5) * 2.0 - 1.0) - 0.5;
      vec2 side = clamp(saw / wide, -0.5, 0.5) * 2.0;
      return 0.5 - 0.5 * side.x * side.y;
    }
    float inBand(vec2 band, float at, float edge) { return smoothstep(band.x - edge, band.x + edge, at) * (1.0 - smoothstep(band.y - edge, band.y + edge, at)); }`,
    `{
      float at = dot(vec3(mix(vCar.x, abs(vCar.x), patternMirror), vCar.yz), patternWay);
      at += patternWave.x * sin(vCar.z / patternWave.y * 6.2832);
      float edge = max(max(fwidth(at) * 0.7, patternSoft), 0.0001);
      if (patternRepeat > 0.0) at = mod(at, patternRepeat);
      float drawn = max(inBand(patternBands.xy, at, edge), inBand(patternBands.zw, at, edge));
      if (patternSquares > 0.0) drawn *= square(vCar, patternSquares);
      if (patternSpots > 0.0) {
        vec3 p = vCar / patternSpots;
        float s = stain(p) * 0.7 + stain(p * 2.3 + 7.0) * 0.3;
        float soft = max(fwidth(s), 0.004);
        drawn *= smoothstep(0.5 - soft, 0.5 + soft, s);
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, patternColor, drawn);
      if (paintEdge.x + paintEdge.y > 0.0) {
        float aside = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        aside = smoothstep(0.15, 0.85, aside);
        float turn = paintEdge.x * 6.2832 * aside;
        // Turning a colour around grey changes its hue only.
        vec3 grey = vec3(0.57735);
        vec3 c = diffuseColor.rgb;
        diffuseColor.rgb = max(c * cos(turn) + cross(grey, c) * sin(turn) + grey * dot(grey, c) * (1.0 - cos(turn)), 0.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), paintEdge.y * aside);
      }
    }`,
  );
  return ({ way = [0, 0, 0], band = NOWHERE, second = NOWHERE, soft = 0, mirror = false, repeat = 0, wave = [0, 1], squares = 0, spots = 0 } = {}, color, { hue = 0, light = 0 } = {}) => {
    uniforms.patternColor.value.set(color);
    uniforms.patternWay.value.fromArray(way);
    uniforms.patternBands.value.fromArray([...band, ...second]);
    uniforms.patternSoft.value = soft;
    uniforms.patternMirror.value = mirror ? 1 : 0;
    uniforms.patternRepeat.value = repeat;
    uniforms.patternWave.value.fromArray(wave);
    uniforms.patternSquares.value = squares;
    uniforms.patternSpots.value = spots;
    uniforms.paintEdge.value.set(hue, light);
  };
}

// Fine squares that catch the light in turns. They fade out before they flicker.
export function addWeave(material) {
  const uniforms = { weave: { value: 1 } };
  drawOnCar(
    material,
    uniforms,
    'uniform float weave;',
    `{
      vec3 facing = abs(cross(dFdx(vCar), dFdy(vCar)));
      vec2 cell = (facing.y >= max(facing.x, facing.z) ? vCar.xz : facing.x >= facing.z ? vCar.zy : vCar.xy) * weave;
      float seen = 1.0 - smoothstep(0.2, 0.6, max(fwidth(cell.x), fwidth(cell.y)));
      float thread = mod(floor(cell.x) + floor(cell.y), 2.0);
      float bend = mix(fract(cell.x), fract(cell.y), thread);
      diffuseColor.rgb *= mix(1.0, mix(0.55, 1.5, thread) * (0.75 + bend * 0.5), seen);
    }`,
  );
  return (perMetre) => (uniforms.weave.value = perMetre);
}
