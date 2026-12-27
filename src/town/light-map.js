// One picture of the town seen from above: how much lamp light falls on every
// spot, and in alpha how far the sea is. The ground and everything standing on
// it read their light from here, so a hundred lamps cost as much as none. A second
// picture tells where that light comes from, a third what stands in its way, and a table
// which lamps are close enough to shine on the asphalt.
import * as THREE from 'three';

const MARGIN = 45;
export const SHORE_RANGE = 32; // Metres to the sea that alpha can tell.
export const BRIGHTEST = 4;
const FARTHEST = 40; // Metres to a lamp that the second picture can tell,
const HIGHEST = 16; // and how high it may hang.
const CELL = 8; // Metres. Every square of the table knows
export const CLOSEST = 4; // this many lamps.

// How much light of a lamp arrives on the ground, from 1 right below it to 0 at its
// radius. `reach` is its height, or more for the wide light of a shop window.
export const lampFalloff = (metres, radius, reach) => Math.max(0, 1 - (metres / radius) ** 2) ** 2 / (1 + (metres / reach) ** 2) ** 1.5;
export const falloffCode = `
float lampFalloff(float metres, float radius, float reach) {
  float edge = max(0.0, 1.0 - metres * metres / (radius * radius));
  return edge * edge / pow(1.0 + metres * metres / (reach * reach), 1.5);
}`;

export const lightUniforms = {
  townLight: { value: null },
  townArea: { value: new THREE.Vector4(0, 0, 1, 1) },
  lampStrength: { value: 1 },
  lampPlaces: { value: null },
  lampShadows: { value: null },
  lampTable: { value: null },
  lampShade: { value: 1 },
  lampBounce: { value: 0 },
  softLight: { value: null },
  thrownBack: { value: 0 },
  skyShade: { value: 0 },
};

export const readLight = `
uniform sampler2D townLight;
uniform vec4 townArea;
uniform float lampStrength;
vec4 townSpot(vec2 at) { return texture2D(townLight, (at - townArea.xy) / townArea.zw); }
vec3 lampsAt(vec4 spot) { return spot.rgb * spot.rgb * ${BRIGHTEST.toFixed(1)} * lampStrength; }`;

// `open` is the share of the light that arrives at a spot of the ground.
export const readLamps = `
uniform sampler2D lampPlaces, lampShadows;
uniform float lampShade, lampBounce;
float lampsOpen(vec2 at) { return mix(1.0, texture2D(lampShadows, (at - townArea.xy) / townArea.zw).r, lampShade); }
// How much brighter or darker than the ground a face is that stands \`above\` it.
float lampsFacing(vec2 at, float above, vec3 facing) {
  vec4 lamp = texture2D(lampPlaces, (at - townArea.xy) / townArea.zw);
  vec2 aside = (lamp.xy * 2.0 - 1.0) * ${FARTHEST.toFixed(1)};
  float high = max(lamp.z * ${HIGHEST.toFixed(1)}, 1.0);
  vec3 toLamp = normalize(vec3(aside.x, high - above, aside.y));
  float onGround = max(normalize(vec3(aside.x, high, aside.y)).y, 0.3);
  float direct = min(max(dot(facing, toLamp), 0.0) / onGround, 1.8);
  return mix(direct, 0.8, lampBounce) * smoothstep(1.9, 0.7, above / high);
}`;

// How much of the lamp a shiny face shows to somebody who looks along `mirrored`.
export const readMirrored = `
float lampsMirrored(vec2 at, float above, vec3 mirrored, float sharp) {
  vec4 lamp = texture2D(lampPlaces, (at - townArea.xy) / townArea.zw);
  vec2 aside = (lamp.xy * 2.0 - 1.0) * ${FARTHEST.toFixed(1)};
  vec3 toLamp = normalize(vec3(aside.x, max(lamp.z * ${HIGHEST.toFixed(1)}, 1.0) - above, aside.y));
  return pow(max(dot(mirrored, toLamp), 0.0), sharp);
}`;

// The light that comes from all sides. `facing` is where the face looks, `above` its height.
export const readSoft = `
uniform sampler2D softLight;
uniform float thrownBack, skyShade;
vec4 softAt(vec2 at, vec3 facing) { return texture2D(softLight, (at + facing.xz * 2.0 - townArea.xy) / townArea.zw); }
// How much of the light of the sky gets down between the houses.
float skyOpen(vec4 soft, float above) { return mix(1.0, mix(soft.a, 1.0, clamp(above / 16.0, 0.0, 1.0)), skyShade); }
// What the lit ground throws back, most of it at what looks down.
vec3 lightThrown(vec4 soft, float above, vec3 facing) {
  return soft.rgb * soft.rgb * ${BRIGHTEST.toFixed(1)} * lampStrength * thrownBack * (0.6 - 0.4 * facing.y) / (1.0 + above * above * 0.02);
}`;

// The nearest lamps of every square of the town: two texels each, with place and radius,
// then colour and reach.
export function tableOf(lights, { x0, z0, width, height }) {
  const [across, down] = [Math.ceil(width / CELL), Math.ceil(height / CELL)];
  const table = new Float32Array(across * CLOSEST * 2 * down * 4);
  for (let k = 0; k < down; k++) {
    for (let i = 0; i < across; i++) {
      const [x, z] = [x0 + (i + 0.5) * CELL, z0 + (k + 0.5) * CELL];
      const outside = (light) => Math.hypot(Math.max(0, Math.abs(light.x - x) - CELL / 2), Math.max(0, Math.abs(light.z - z) - CELL / 2)) / light.radius;
      const near = lights.map((light) => ({ light, share: outside(light) })).filter(({ share }) => share < 1);
      near.sort((a, b) => a.share - b.share);
      near.slice(0, CLOSEST).forEach(({ light }, n) => {
        const at = (k * across * CLOSEST + i * CLOSEST + n) * 8;
        table.set([light.x, light.y, light.z, light.radius, ...light.rgb, light.reach], at);
      });
    }
  }
  return { table, across, down };
}
export const readTable = `
uniform highp sampler2D lampTable;
bool lampAt(vec2 at, int n, out vec4 place, out vec4 light) {
  ivec2 square = ivec2(floor((at - townArea.xy) / ${CELL.toFixed(1)}));
  if (any(lessThan(square, ivec2(0))) || square.x * ${CLOSEST * 2} >= textureSize(lampTable, 0).x || square.y >= textureSize(lampTable, 0).y) return false;
  ivec2 first = ivec2((square.x * ${CLOSEST} + n) * 2, square.y);
  place = texelFetch(lampTable, first, 0);
  light = texelFetch(lampTable, first + ivec2(1, 0), 0);
  return place.w > 0.0;
}`;

let old = []; // The targets of the shadows and of the soft light.

// Every light is { x, y, z, radius, color, strength }. `draw` returns a target with what stands
// in the way of them and one with the soft light. The light of signs is too weak to glitter.
export function createLightMap(town, lights, { strength, spread, shade, bounce, thrown, skyShade: shadeOfSky }, draw) {
  const points = town.edge.flat();
  const x0 = Math.floor(Math.min(...points.map(([x]) => x)) - MARGIN);
  const z0 = Math.floor(Math.min(...points.map(([, z]) => z)) - MARGIN);
  const width = Math.ceil(Math.max(...points.map(([x]) => x)) + MARGIN - x0);
  const height = Math.ceil(Math.max(...points.map(([, z]) => z)) + MARGIN - z0);
  const sums = new Float32Array(width * height * 4);
  const around = (x, z, radius, visit) => {
    for (let k = Math.max(0, Math.floor(z - radius - z0)); k < Math.min(height, z + radius - z0); k++) {
      for (let i = Math.max(0, Math.floor(x - radius - x0)); i < Math.min(width, x + radius - x0); i++) visit((k * width + i) * 4, x0 + i + 0.5, z0 + k + 0.5);
    }
  };
  const places = new Float32Array(width * height * 4); // Metres to the lamps, their height, and how much each counts.
  const color = new THREE.Color();
  for (const light of lights) {
    color.set(light.color).multiplyScalar(light.strength);
    light.rgb = color.toArray();
    light.brightness = (color.r + color.g + color.b) / 3;
    const above = Math.min(HIGHEST, Math.max(1, light.y - (town.terrain?.height(light.x, light.z) ?? 0)));
    light.reach = Math.max(above, light.radius * spread);
    around(light.x, light.z, light.radius, (at, x, z) => {
      const share = lampFalloff(Math.hypot(x - light.x, z - light.z), light.radius, light.reach);
      const weight = share * light.brightness;
      places[at] += (light.x - x) * weight;
      places[at + 1] += (light.z - z) * weight;
      places[at + 2] += above * weight;
      places[at + 3] += weight;
      sums[at] += color.r * share;
      sums[at + 1] += color.g * share;
      sums[at + 2] += color.b * share;
    });
  }
  const { shore } = town;
  for (let i = 3; i < sums.length; i += 4) sums[i] = SHORE_RANGE;
  for (let n = 1; n < shore.length; n++) {
    const [a, b] = [shore[n - 1], shore[n]];
    around((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, SHORE_RANGE + 2, (at, x, z) => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      sums[at + 3] = Math.min(sums[at + 3], Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
    });
  }
  // Roots keep the dark end smooth in eight bits.
  const pixels = Uint8Array.from(sums, (value, i) => 255 * Math.min(1, i % 4 === 3 ? value / SHORE_RANGE : Math.sqrt(value / BRIGHTEST)));
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const directions = new Uint8Array(places.length);
  for (let i = 0; i < places.length; i += 4) {
    const total = places[i + 3] || 1;
    directions[i] = 255 * Math.min(1, Math.max(0, places[i] / total / FARTHEST / 2 + 0.5));
    directions[i + 1] = 255 * Math.min(1, Math.max(0, places[i + 1] / total / FARTHEST / 2 + 0.5));
    directions[i + 2] = 255 * Math.min(1, (places[i + 3] ? places[i + 2] / total : 7) / HIGHEST);
    directions[i + 3] = 255;
  }
  const lampPlaces = new THREE.DataTexture(directions, width, height);
  lampPlaces.minFilter = lampPlaces.magFilter = THREE.LinearFilter;
  lampPlaces.needsUpdate = true;
  const { table, across, down } = tableOf(lights.filter(({ isSign }) => !isSign), { x0, z0, width, height });
  const lampTable = new THREE.DataTexture(table, across * CLOSEST * 2, down, THREE.RGBAFormat, THREE.FloatType);
  lampTable.needsUpdate = true;

  const { townArea, lampStrength, lampShade, lampBounce, thrownBack, skyShade } = lightUniforms;
  townArea.value.set(x0, z0, width, height);
  lampStrength.value = strength;
  lampShade.value = shade;
  lampBounce.value = bounce;
  thrownBack.value = thrown;
  skyShade.value = shadeOfSky;
  for (const target of old) target.dispose();
  for (const [name, next] of Object.entries({ townLight: texture, lampPlaces, lampTable })) {
    lightUniforms[name].value?.dispose();
    lightUniforms[name].value = next;
  }
  const { shadows, soft } = draw(townArea.value, lights);
  old = [shadows, soft];
  lightUniforms.lampShadows.value = shadows.texture;
  lightUniforms.softLight.value = soft.texture;
}
