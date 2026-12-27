// Shader code for what the town is made of: wood, roof tiles, blocks of stone, cloth, bark,
// leaves, paving and kerb stones. Everything is drawn from its place, so there are no pictures
// to load, and small things fade out before they get thinner than a pixel.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';

// What `part.y` says about a surface. A leaf adds a fraction of its own, which tells it from
// its neighbours. The numbers above belong to walls and to the lamps of traffic lights.
const [WOOD, TILE, STONE, PLAIN, LEAF, CLOTH, BARK] = [-11, -12, -13, -14, -15, -16, -17];
export const PERSON = -18;
export const BRAKE = -21; // The tail lights of the traffic. How bright they are is up to each car.
const LACQUER = -19;
const POSTER = -20;
const ROCK = -22;
const SHEET = -23; // Painted sheet metal that has been outside for years.
export const STUFFS = {
  wood: WOOD, woodDark: WOOD, shutter: WOOD,
  tile: TILE,
  stone: STONE, base: STONE, limestone: STONE, stoneWarm: STONE, fieldStone: STONE,
  trim: PLAIN, concrete: PLAIN, terracotta: PLAIN, greyTrim: PLAIN, greyWall: PLAIN,
  cliff: ROCK, rockA: ROCK, rockB: ROCK,
  sheetA: SHEET, sheetB: SHEET, sheetC: SHEET, sheetD: SHEET, tin: SHEET, rust: SHEET,
  leafA: LEAF, leafB: LEAF, leafC: LEAF,
  awningA: CLOTH, awningB: CLOTH, awningC: CLOTH, awningD: CLOTH,
  trunk: BARK, palmTrunk: BARK,
  paint: LACQUER, glass: LACQUER,
  poster: POSTER,
};
const CORE = 96; // The number of the crown behind the leaves. town_kit.py gives the numbers.

// How many corners of a part come before its single leaves.
export function leavesFrom(name, { index, attributes: { uv } }) {
  if (STUFFS[name] !== LEAF || !uv) return index.count;
  let i = 0;
  while (i < index.count && [0, CORE].includes(Math.round(uv.getX(index.getX(i))))) i++;
  return i;
}
// Posters have a number too, so that no two next to each other are the same.
export const stuffOf = (name, piece) => (name === 'poster' ? POSTER - (piece % 50) / 100 : STUFFS[name] === LEAF ? LEAF - (piece % (CORE + 1)) / 100 : STUFFS[name]);

const pair = () => ({ value: new THREE.Vector2() });
const number = () => ({ value: 0 });
export const stuffUniforms = {
  boards: pair(), // Metres of a board, and how strong its grain is.
  tiles: pair(),
  blocks: pair(),
  mottles: number(),
  clothFolds: number(),
  leafTone: pair(), // How much leaves differ, and how dark the crown is between them.
  leafLight: number(),
  leafSway: pair(), // Metres, and turns in a second.
  leafTime: number(),
  sheetRust: number(),
  stuffRange: number(),
};
// Bare rock, on the slopes and on what lies there.
export const rockUniforms = { rockLook: pair() }; // How deep its cracks are, and how much its colour differs.
export const pavingUniforms = { slabSize: pair(), slabTone: number(), moss: number(), kerbStone: pair(), blades: number() };

function applyData() {
  const { wood, roof, stone, cloth, leaves, paving, kerb, grass, rock, sheet, detailRange } = data.surfaces;
  rockUniforms.rockLook.value.set(rock.cracks, rock.tone);
  stuffUniforms.sheetRust.value = sheet.rust;
  stuffUniforms.boards.value.set(wood.board, wood.grain);
  stuffUniforms.tiles.value.set(roof.across, roof.along);
  stuffUniforms.blocks.value.set(stone.across, stone.high);
  stuffUniforms.mottles.value = stone.mottles;
  stuffUniforms.clothFolds.value = cloth.folds;
  stuffUniforms.leafTone.value.set(leaves.tone, leaves.inside);
  stuffUniforms.leafLight.value = leaves.through;
  stuffUniforms.leafSway.value.set(leaves.sway, 1 / leaves.swaySeconds);
  stuffUniforms.stuffRange.value = detailRange;
  pavingUniforms.slabSize.value.set(paving.long, paving.wide);
  pavingUniforms.slabTone.value = paving.tone;
  pavingUniforms.moss.value = paving.moss;
  pavingUniforms.kerbStone.value.set(kerb.length, kerb.wear);
  pavingUniforms.blades.value = grass.blades;
}
applyData();
onDataChange('surfaces', applyData);

export const blowLeaves = (dt) => (stuffUniforms.leafTime.value = (stuffUniforms.leafTime.value + dt) % 3600);

// Leaves move a little in the wind, each in its own time.
export const leafVertex = {
  declare: 'uniform vec2 leafSway; uniform float leafTime;',
  assign: `
        if (part.y < ${(LEAF + 0.005).toFixed(3)} && part.y > ${(LEAF - 0.999).toFixed(3)}) {
          float own = fract(-part.y) * 40.0 + vTown.x * 0.3 + vTown.z * 0.2;
          float turn = leafTime * leafSway.y * 6.2832;
          transformed += leafSway.x * vec3(sin(turn + own), 0.5 * sin(turn * 1.7 + own * 1.3), cos(turn * 0.8 + own));
        }`,
};

// Printed paper: a colour, a picture of a few shapes, and lines that are too small to read.
const posterCode = `
vec3 posterAt(vec4 pane, float number) {
  vec2 at = pane.xy / pane.zw; // From -0.5 to 0.5.
  vec2 metres = pane.xy;
  float blur = max(fwidth(metres.x), fwidth(metres.y)) + 0.002;
  float kind = floor(hash(vec2(number, 1.0)) * 4.0);
  float hue = hash(vec2(number, 2.0));
  vec3 paper = hue < 0.25 ? vec3(0.78, 0.2, 0.12) : hue < 0.5 ? vec3(0.9, 0.72, 0.38) : hue < 0.75 ? vec3(0.08, 0.2, 0.32) : vec3(0.1, 0.34, 0.27);
  vec3 ink = hue < 0.25 ? vec3(0.95, 0.85, 0.6) : hue < 0.5 ? vec3(0.42, 0.09, 0.08) : hue < 0.75 ? vec3(0.95, 0.45, 0.2) : vec3(0.93, 0.85, 0.7);
  float high = metres.y - pane.w * 0.12;
  float size = min(pane.z, pane.w) * 0.36;
  float away = length(vec2(metres.x, high));
  float shape = 0.0;
  if (kind < 0.5) {
    // The sun over the sea.
    shape = smoothstep(blur, -blur, away - size) * (high > 0.0 ? 1.0 : step(0.45, fract(high / size * 4.5)));
  } else if (kind < 1.5) {
    // A record.
    shape = smoothstep(blur, -blur, away - size) * smoothstep(-blur, blur, away - size * 0.12);
    shape *= mix(1.0, 0.55 + 0.45 * step(0.3, fract(away / size * 9.0)), step(size * 0.4, away));
  } else if (kind < 2.5) {
    // A sailing boat on the waves.
    float up = high / size, across = metres.x / size, edge = blur / size;
    float sails = max(step(0.04, across) * smoothstep(edge, -edge, across - 0.62 * (0.95 - up)), step(across, -0.04) * smoothstep(edge, -edge, -across - 0.42 * (0.7 - up))) * step(-0.25, up);
    float hull = smoothstep(edge, -edge, abs(across) - 0.75 - 0.5 * (up + 0.35)) * step(up, -0.35) * step(-0.62, up);
    float waves = smoothstep(edge, -edge, abs(up + 0.85 + 0.06 * sin(across * 12.0)) - 0.05);
    shape = max(max(sails, hull), waves * step(abs(across), 1.0));
  } else {
    // Hills.
    float ridge = size * (0.35 * sin(at.x * 7.0 + number) + 0.25 * sin(at.x * 15.0));
    shape = max(smoothstep(blur, -blur, high - ridge) * step(-size, high), smoothstep(blur, -blur, length(vec2(metres.x - size * 0.4, high - size * 0.75)) - size * 0.22));
  }
  vec3 color = mix(paper, ink, shape);
  // The headline and small print below the picture.
  float line = (at.y + 0.46) * 11.0;
  if (at.y < -0.2 && abs(at.x) < 0.42) {
    float row = floor(line);
    bool headline = row > 1.5;
    float words = headline ? smoothNoise(vec2(at.x * 16.0 + number, 1.0)) : smoothNoise(vec2(at.x * 38.0 + number, row));
    color = mix(color, ink, step(headline ? 0.3 : 0.42, words) * step(headline ? 0.12 : 0.35, fract(line)) * step(row, 2.5));
  }
  // A pale rim, folds, and years of sun and rain.
  vec2 left = pane.zw * 0.5 - abs(metres);
  color = mix(vec3(0.82, 0.78, 0.7), color, smoothstep(0.018 - blur, 0.018 + blur, min(left.x, left.y)));
  float worn = smoothNoise(metres * 3.0 + number) * 0.6 + smoothNoise(metres * 13.0) * 0.4;
  color = mix(color, vec3(dot(color, vec3(0.33))) + 0.1, 0.25 * worn);
  // Corners that somebody pulled off.
  float torn = smoothstep(0.78, 0.8, worn + 0.45 * smoothstep(0.12, 0.0, min(left.x, left.y)));
  return mix(color * (0.8 + 0.3 * worn), vec3(0.5, 0.46, 0.4), torn);
}
`;

// Layers that lie a little askew, broken by cracks. `up` is the height in metres.
export const rockCode = `
uniform vec2 rockLook;
vec3 rockAt(vec3 color, vec2 at, float up, float blur, out float height) {
  float bent = up + 0.18 * at.x + 2.6 * smoothNoise(at * 0.13) + 0.5 * smoothNoise(at * vec2(0.9, 0.5));
  bent += 0.45 * sin(bent * 1.9); // Thick and thin layers.
  float layer = floor(bent * 0.95);
  float rest = fract(bent * 0.95);
  float far = smoothstep(0.35, 0.08, blur), near = smoothstep(0.06, 0.012, blur);
  float ledge = mix(1.0, smoothstep(0.0, 0.1 + blur, rest) * smoothstep(1.0, 0.75, rest), 0.4 + 0.6 * smoothNoise(at * 0.7 + layer * 5.0));
  // Cracks that wander across the layers and end somewhere.
  float split = abs(smoothNoise(vec2(at.x * 0.55 + bent * 0.3, bent * 0.4) + 0.35 * smoothNoise(at * 1.6)) - 0.5) * 2.0;
  float crack = mix(1.0, smoothstep(0.0, 0.07 + blur, split), smoothstep(0.4, 0.6, smoothNoise(at * 0.35 + 23.0)));
  float rough = smoothNoise(at * 3.1) * 0.45 + smoothNoise(at * 9.0 + layer) * 0.35 + smoothNoise(at * 31.0) * 0.2 * near;
  height = far * (ledge * 2.2 + crack * 1.6) + near * rough * 1.6;
  float tone = hash(vec2(layer, 9.0)) - 0.5;
  vec3 result = color * (1.0 + rockLook.y * (tone * 0.7 + (rough - 0.45) * 0.9));
  result *= 1.0 - rockLook.x * far * (0.45 * (1.0 - ledge) + 0.55 * (1.0 - crack));
  return mix(result, result * vec3(0.75, 0.88, 0.62), smoothstep(0.6, 0.85, smoothNoise(at * 0.4 + 17.0)) * 0.5);
}`;

export const stuffCode = `${posterCode}
${rockCode}
uniform vec2 boards, tiles, blocks, leafTone;
uniform float mottles, clothFolds, leafLight, stuffRange, sheetRust;

// A little hill between two joints: 0 in the joint and 1 on the stone.
float stoneAt(vec2 place, vec2 size, float joint, float blur, out vec2 cell) {
  place /= size;
  place.x += mod(floor(place.y), 2.0) * 0.5;
  cell = floor(place);
  vec2 left = (0.5 - abs(fract(place) - 0.5)) * size;
  return smoothstep(joint * 0.4, joint + blur, min(left.x, left.y));
}

// The colour of a surface. \`at\` are metres along it and up on it, and \`height\` its relief.
vec3 stuffAt(vec3 color, int kind, vec2 at, vec2 wide, float own, bool isLevel, float seed, out float height) {
  height = 0.0;
  vec3 result = color;
  float blur = max(wide.x, wide.y);
  vec2 cell = vec2(0.0);
  float near = smoothstep(0.1, 0.02, blur);
  if (kind == ${-WOOD}) {
    float board = floor(at.x / boards.x);
    float side = (0.5 - abs(fract(at.x / boards.x) - 0.5)) * boards.x;
    float gap = isLevel ? 1.0 : smoothstep(0.002, 0.006 + blur, side);
    float tone = isLevel ? 0.5 : hash(vec2(board, seed));
    float grain = smoothNoise(vec2(at.x * 95.0 + 3.0 * smoothNoise(at * vec2(5.0, 1.3)), at.y * 2.6 + tone * 31.0)) - 0.5;
    float veins = smoothNoise(vec2(at.x * 17.0, at.y * 0.9 + tone * 17.0)) - 0.5;
    height = near * (gap + grain * 0.25);
    result = color * (1.0 + boards.y * ((grain * 0.7 + veins * 0.8) * near + (tone - 0.5) * 0.6)) * mix(1.0, gap * 0.65 + 0.35, near);
  }
  if (kind == ${-TILE}) {
    // Rows of round tiles, each lying on the one below.
    vec2 place = at / tiles;
    float row = floor(place.y), rest = fract(place.y);
    vec2 seen = smoothstep(vec2(0.7), vec2(0.25), wide / tiles);
    float round_ = sqrt(max(0.0, 1.0 - pow(fract(place.x) * 2.0 - 1.0, 2.0)));
    float one = hash(vec2(floor(place.x), row) + seed);
    height = seen.x * round_ * 3.5 + seen.y * (1.0 - rest) * 2.0;
    float shade = mix(0.86, 0.42 + 0.58 * round_, seen.x) * mix(0.9, 0.55 + 0.45 * smoothstep(0.0, 0.3, 1.0 - rest), seen.y);
    vec3 baked = mix(color, color * vec3(0.78, 0.7, 0.68), one);
    baked = mix(baked, color * vec3(1.25, 1.15, 1.0), step(0.86, one) * seen.x * seen.y);
    float lichen = smoothstep(0.62, 0.8, smoothNoise(at * 0.8 + seed)) * 0.35;
    result = mix(baked * shade * 1.15, vec3(0.16, 0.17, 0.11), lichen);
  }
  float cloudy = smoothNoise(at * 1.7 + seed) * 0.5 + smoothNoise(at * 6.3) * 0.3 + smoothNoise(at * 23.0) * 0.2 * near + 0.1 * (1.0 - near);
  if (kind == ${-STONE}) {
    float block = isLevel ? 1.0 : stoneAt(at, blocks, 0.014, blur, cell);
    float tone = isLevel ? 0.5 : hash(cell + seed);
    height = near * (block * 1.4 + cloudy * 0.8);
    result = color * (1.0 + mottles * ((tone - 0.5) * 0.9 + (cloudy - 0.5) * 1.1)) * mix(1.0, 0.5 + 0.5 * block, near);
  }
  if (kind == ${-PLAIN}) {
    float drip = isLevel ? 0.0 : smoothstep(0.55, 0.9, smoothNoise(vec2(at.x * 6.0, at.y * 0.5 + seed)));
    height = near * cloudy * 0.5;
    result = color * (1.0 + mottles * (cloudy - 0.5) * 0.7) * (1.0 - mottles * 0.5 * drip);
  }
  if (kind == ${-LEAF}) {
    // Behind the leaves the crown is dark, which makes it look deep.
    float number = floor(own * 100.0 + 0.5);
    float tone = hash(vec2(number, 3.0));
    vec3 tint = mix(vec3(0.72, 0.86, 0.8), vec3(1.4, 1.2, 0.7), tone);
    result = color * mix(vec3(1.0), tint, leafTone.x) * (0.92 + 0.3 * leafTone.x * hash(vec2(number, 11.0)));
    if (number > ${CORE - 0.5}) result = color * leafTone.y;
    if (number < 0.5) result = color; // A plant without single leaves.
  }
  if (kind == ${-CLOTH}) {
    float fold = sin(at.x * 9.0 + smoothNoise(at * 1.3) * 4.0) * 0.5 + 0.5;
    float thread = mix(0.5, hash(floor(at * 260.0)), smoothstep(0.006, 0.002, blur));
    height = near * fold * 0.8;
    result = color * (1.0 - clothFolds * 0.4 * (1.0 - fold)) * (1.0 - clothFolds * 0.5 * smoothstep(0.55, 0.85, cloudy)) * (0.94 + 0.12 * thread);
  }
  if (kind == ${-BARK}) {
    float crack = smoothNoise(vec2(at.x * 60.0 + 2.0 * smoothNoise(vec2(at.y * 3.0, seed)), at.y * 1.7)) * 0.65 + smoothNoise(vec2(at.x * 130.0, at.y * 6.0)) * 0.35;
    height = near * crack * 1.2;
    result = color * mix(0.95, 0.65 + 0.65 * crack, near);
  }
  if (kind == ${-ROCK}) result = rockAt(color, at, at.y, blur, height);
  if (kind == ${-SHEET}) {
    // Rust runs down from the screws and comes up from the ground.
    float run = smoothNoise(vec2(at.x * 8.0, at.y * 0.45 + seed)) * 0.6 + smoothNoise(vec2(at.x * 27.0, at.y * 1.4)) * 0.4;
    float patches_ = smoothNoise(at * 1.1 + seed * 3.0) * 0.65 + smoothNoise(at * 5.3) * 0.35;
    float eaten = sheetRust * smoothstep(0.52, 0.8, run * 0.45 + patches_ * 0.62);
    float dents = smoothNoise(at * 2.3 + seed);
    height = near * eaten * smoothNoise(at * 60.0) * 0.7 + 0.8 * dents * near;
    result = color * (0.86 + 0.24 * cloudy);
    result = mix(result, vec3(0.2, 0.085, 0.035) * (0.7 + 0.8 * smoothNoise(at * 17.0)), eaten);
  }
  return result;
}`;

// Runs after the walls and windows found their colour.
export const stuffPaint = `
        if (vPart.y < -10.5 && seen < stuffRange) {
          int kind = int(floor(0.01 - vPart.y));
          float own = -vPart.y - float(kind);
          vec3 face = normalize(vFace.xyz);
          float level = length(face.xz);
          bool isLevel = level < 0.3;
          vec2 at = isLevel ? vTown.xz : vec2(dot(vTown.xz, vec2(face.z, -face.x) / level), vAbove / level);
          if (kind == ${-BARK}) at = vec2(atan(face.x, face.z) * 0.16, vAbove);
          vec2 wide = kind == ${-BARK} ? vec2(length(fwidth(vTown))) : fwidth(at) * 1.2;
          float height;
          vec3 made = stuffAt(diffuseColor.rgb, kind, at, wide, own, isLevel, floor(vOwn.a * 97.0), height);
          float share = smoothstep(stuffRange, stuffRange * 0.6, seen);
          diffuseColor.rgb = mix(diffuseColor.rgb, made, share);
          bump = height * share;
        }
        if (vPart.y < ${(POSTER + 0.005).toFixed(3)} && vPart.y > ${(POSTER - 0.6).toFixed(3)}) diffuseColor.rgb = posterAt(vPane, floor(-vPart.y * 100.0 + 0.5) + floor(vOwn.a * 97.0) * 3.0);`;

// Leaves let some of the light through that falls on their other side.
export const leafGlow = `
        if (vPart.y < ${(LEAF + 0.005).toFixed(3)} && vPart.y > ${(LEAF - 0.999).toFixed(3)}) outgoingLight += diffuseColor.rgb * vec3(1.1, 1.0, 0.5) * lampsAt(spot) * lampsOpen(vTown.xz) * lampsFacing(vTown.xz, vAbove, -facing) * leafLight;`;

// Paint and glass of parked cars mirror the nearest lamp.
export const lacquerRough = `if (abs(vPart.y - ${LACQUER.toFixed(1)}) < 0.1) roughnessFactor = 0.22;`;
export const lacquerGlow = `
        if (abs(vPart.y - ${LACQUER.toFixed(1)}) < 0.1) {
          vec3 mirrored = reflect(normalize(vTown - cameraPosition), facing);
          outgoingLight += lampsAt(spot) * (1.6 * lampsMirrored(vTown.xz, vAbove, mirrored, 350.0) + 0.12 * lampsMirrored(vTown.xz, vAbove, mirrored, 14.0));
        }`;

export const pavingCode = 'uniform vec2 slabSize, kerbStone;\nuniform float slabTone, moss, blades, relief;';
// Paving stones laid like bricks. Sets \`paved\` and the relief.
export const pavingPaint = `
        float seen = length(cameraPosition - vTown);
        float bump = 0.0;
        vec3 paved;
        {
          vec2 place = vTown.xz / slabSize;
          place.x += mod(floor(place.y), 2.0) * 0.5;
          vec2 cell = floor(place);
          vec2 left = (0.5 - abs(fract(place) - 0.5)) * slabSize;
          float blur = max(fwidth(vTown.x) + fwidth(vTown.z), 0.002);
          float near = smoothstep(0.3, 0.05, blur);
          float body = mix(1.0, smoothstep(0.003, 0.014 + blur, min(left.x, left.y)), near);
          float tone = mix(0.5, hash(cell), smoothstep(0.5, 0.15, blur));
          float dirt = smoothNoise(vTown.xz * 0.45) * 0.55 + smoothNoise(vTown.xz * 1.9) * 0.3 + smoothNoise(vTown.xz * 11.0) * 0.15;
          float grain = hash(floor(vTown.xz * 130.0));
          paved = slab * (1.0 + slabTone * (tone - 0.5) * 1.6 + slabTone * 0.5 * step(0.8, tone)) * (0.72 + 0.5 * dirt);
          paved *= 1.0 + 0.14 * (grain - 0.5) * smoothstep(0.02, 0.006, blur);
          vec3 joint = mix(slab * 0.35, vec3(0.05, 0.075, 0.025), moss * smoothstep(0.45, 0.65, dirt));
          paved = mix(joint, paved, body);
          // Old chewing gum.
          float spot_ = smoothstep(0.5, 0.0, length(fract(vTown.xz * 1.7) - 0.5) * 9.0 + 3.0 * step(0.13, hash(floor(vTown.xz * 1.7) + 4.0)));
          paved *= 1.0 - 0.35 * spot_;
          bump = near * (body * 1.3 + 0.25 * grain * smoothstep(0.02, 0.006, blur) + hash(cell + 9.0) * 0.5);
        }`;

// Kerb stones, worn and dirty at their foot. \`vAlong\` are the metres along the street.
export const kerbPaint = `
        float seen = length(cameraPosition - vTown);
        float bump = 0.0;
        {
          float blur = max(length(fwidth(vTown)), 0.002);
          float near = smoothstep(0.25, 0.04, blur);
          float place = vAlong / kerbStone.x;
          float left = (0.5 - abs(fract(place) - 0.5)) * kerbStone.x;
          float body = mix(1.0, smoothstep(0.004, 0.012 + blur, left), near);
          float tone = hash(vec2(floor(place), 5.0));
          vec2 at = vec2(vAlong, vTown.y * 2.0 + vTown.x * 0.5);
          float worn = smoothNoise(at * 2.1) * 0.5 + smoothNoise(at * 8.0) * 0.3 + mix(0.5, smoothNoise(at * 30.0), smoothstep(0.02, 0.006, blur)) * 0.2;
          // Tyres leave black marks where they touch.
          float rubbed = smoothstep(0.6, 0.85, smoothNoise(vec2(vAlong * 0.35, 3.0))) * smoothstep(0.4, 0.7, smoothNoise(vec2(vAlong * 1.7, vTown.y * 14.0)));
          diffuseColor.rgb *= (1.0 - kerbStone.y * (0.35 * tone + 0.75 * (1.0 - worn) + 0.5 * rubbed)) * (0.35 + 0.65 * body);
          bump = near * (body * 1.5 + worn * 0.8);
        }`;
