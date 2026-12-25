// One picture of the town seen from above: how much lamp light falls on every
// spot, and in alpha how far the sea is. The ground and everything standing on
// it read their light from here, so a hundred lamps cost as much as none.
import * as THREE from 'three';

const MARGIN = 45;
export const SHORE_RANGE = 32; // Metres to the sea that alpha can tell.
export const BRIGHTEST = 4;

export const lightUniforms = {
  townLight: { value: null },
  townArea: { value: new THREE.Vector4(0, 0, 1, 1) },
  lampStrength: { value: 1 },
};

export const readLight = `
uniform sampler2D townLight;
uniform vec4 townArea;
uniform float lampStrength;
vec4 townSpot(vec2 at) { return texture2D(townLight, (at - townArea.xy) / townArea.zw); }
vec3 lampsAt(vec4 spot) { return spot.rgb * spot.rgb * ${BRIGHTEST.toFixed(1)} * lampStrength; }`;

// Every light is { x, z, radius, color, strength }.
export function createLightMap(town, lights) {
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
  const color = new THREE.Color();
  for (const light of lights) {
    color.set(light.color).multiplyScalar(light.strength);
    around(light.x, light.z, light.radius, (at, x, z) => {
      const share = Math.max(0, 1 - ((x - light.x) ** 2 + (z - light.z) ** 2) / light.radius ** 2) ** 2;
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
  lightUniforms.townLight.value?.dispose();
  lightUniforms.townLight.value = texture;
  lightUniforms.townArea.value.set(x0, z0, width, height);
}
