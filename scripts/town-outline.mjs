// Prints the outlines of the town for the scripts in scripts/blender.
import { readFileSync } from 'node:fs';
import { createTown } from '../src/town/roads.js';

const map = JSON.parse(readFileSync(new URL('../src/data/map.json', import.meta.url), 'utf8'));
const { edge, pavement, shore, lots, roads, terrain } = createTown(map);
const { x0, z0, cell, across, heights } = terrain;
console.log(JSON.stringify({ edge, pavement, shore, lots, ground: { x0, z0, cell, across, heights: Array.from(heights, (y) => Math.round(y * 10) / 10) }, roads: roads.map(({ name, width, closed, canyon, samples }) => ({ name, region: map.roads[name].region, width, closed, canyon, samples: samples.map(({ x, z }) => [x, z]) })) }));
