// Loads the models made in Blender and paints them with the colours in the data files.
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const files = import.meta.glob('./assets/{characters,sets}/*.glb', { query: '?url', import: 'default', eager: true });
const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader()); // Vehicles are stored compressed.

export function loadFile(name) {
  const path = Object.keys(files).find((file) => file.endsWith(`/${name}.glb`));
  return loader.loadAsync(files[path]);
}

export async function loadModel(name) {
  const { scene: model } = await loadFile(name);
  const materials = {};
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = object.receiveShadow = true;
    (materials[object.material.name] ??= new Set()).add(object.material);
  });
  return {
    model,
    // `finish` may return more material settings for a part.
    paint(colors, finish = () => ({})) {
      for (const [part, color] of Object.entries(colors)) {
        for (const material of materials[part] ?? []) {
          material.color.set(color);
          const { emissive, ...rest } = finish(part, color);
          if (emissive) material.emissive.set(emissive);
          Object.assign(material, { roughness: 0.85 }, rest);
        }
      }
    },
  };
}
