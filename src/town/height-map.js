// The heights of the terrain as a texture, and where it lies. A flat world has one height.
import * as THREE from 'three';

export function createHeightMap({ cell = 1, x0 = 0, z0 = 0, across = 1, heights = [0] } = {}) {
  const down = heights.length / across;
  const texture = new THREE.DataTexture(Uint16Array.from(heights, (y) => THREE.DataUtils.toHalfFloat(y)), across, down, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, area: new THREE.Vector4(x0 - cell / 2, z0 - cell / 2, across * cell, down * cell) };
}
