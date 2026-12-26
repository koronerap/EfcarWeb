// Loads the places and props of the story. Their colours are in story.json.
import { data, onDataChange } from '../data/index.js';
import { loadModel } from '../models.js';

const SHINY = ['bottleA', 'bottleB', 'china', 'metal', 'steel', 'glassDark', 'glassPane', 'brass'];

function finish(part, color) {
  const glow = data.story.glow[part];
  if (glow) return { emissive: color, emissiveIntensity: glow };
  if (part === 'oil') return { roughness: 0.08 };
  if (SHINY.includes(part)) return { roughness: 0.35 };
  return part === 'leather' ? { roughness: 0.55 } : {};
}

// The car seen from the inside has the paint of the car being driven.
const painters = [];
let carPaint;
export function setCarPaint(color) {
  carPaint = color;
  for (const apply of painters) apply();
}

export async function loadPlace(name) {
  const { model, paint } = await loadModel(name);
  const apply = () => paint({ ...data.story.colors, paint: carPaint ?? data.car.colors.paint }, finish);
  apply();
  painters.push(apply);
  onDataChange('story', apply);
  onDataChange('car', apply);
  return model;
}
