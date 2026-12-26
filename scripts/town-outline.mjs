// Prints the outlines of the town for the scripts in scripts/blender.
import { readFileSync } from 'node:fs';
import { findCrossings, findStops } from '../src/town/crossings.js';
import { createTown, smoothLine } from '../src/town/roads.js';

const map = JSON.parse(readFileSync(new URL('../src/data/map.json', import.meta.url), 'utf8'));
const town = createTown(map);
const { edge, pavement, shore, lots, roads, terrain } = town;
const stops = findStops(findCrossings(town, map));
const { x0, z0, cell, across, heights } = terrain;
console.log(JSON.stringify({ edge, pavement, shore, lots, stops, railway: smoothLine(map.railway.points.map((text) => text.split(' ').map(Number)), false, 0.5), ground: { x0, z0, cell, across, heights: Array.from(heights, (y) => Math.round(y * 10) / 10) }, roads: roads.map(({ name, width, closed, canyon, samples }) => ({ name, region: map.roads[name].region, width, closed, canyon, samples: samples.map(({ x, z }) => [x, z]) })) }));
