// Prints the outlines of the town for the scripts in scripts/blender.
import { readFileSync } from 'node:fs';
import { createTown } from '../src/town/roads.js';

const map = JSON.parse(readFileSync(new URL('../src/data/map.json', import.meta.url), 'utf8'));
const { edge, pavement, shore, lots, roads } = createTown(map);
console.log(JSON.stringify({ edge, pavement, shore, lots, roads: roads.map(({ name, width, closed, samples }) => ({ name, region: map.roads[name].region, width, closed, samples: samples.map(({ x, z }) => [x, z]) })) }));
