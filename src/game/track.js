// Places along a road, without any graphics. Lateral distance is positive to the left
// of the driving direction.
import { clamp } from './math.js';

export const STEP = 2; // Metres between samples.
const SEARCH = 25;

export function pointAt(track, along, lateral = 0) {
  const index = clamp(Math.round(along / STEP), 0, track.samples.length - 1);
  const sample = track.samples[index];
  const ahead = along - index * STEP;
  const heading = sample.heading + sample.curvature * ahead;
  const middle = sample.heading + (sample.curvature * ahead) / 2;
  return {
    x: sample.x + Math.sin(middle) * ahead + Math.cos(heading) * lateral,
    z: sample.z + Math.cos(middle) * ahead - Math.sin(heading) * lateral,
    heading,
    curvature: sample.curvature,
  };
}

// `near` is the previous place, so crossing roads never confuse the search.
export function locate(track, x, z, near) {
  const { samples } = track;
  const center = near ? Math.round(near.along / STEP) : 0;
  const from = near ? Math.max(0, center - SEARCH) : 0;
  const to = near ? Math.min(samples.length - 1, center + SEARCH) : samples.length - 1;
  let best = from;
  let closest = Infinity;
  for (let i = from; i <= to; i++) {
    const distance = (samples[i].x - x) ** 2 + (samples[i].z - z) ** 2;
    if (distance < closest) [best, closest] = [i, distance];
  }
  const sample = samples[best];
  const dx = x - sample.x;
  const dz = z - sample.z;
  const ahead = dx * Math.sin(sample.heading) + dz * Math.cos(sample.heading);
  return {
    along: best * STEP + ahead,
    lateral: dx * Math.cos(sample.heading) - dz * Math.sin(sample.heading),
    heading: sample.heading + sample.curvature * ahead,
    curvature: sample.curvature,
  };
}
