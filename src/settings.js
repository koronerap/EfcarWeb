// What the player chose in the settings. Defaults come from src/data.
import { data, onDataChange } from './data/index.js';
import { clamp } from './game/math.js';
import { rebind, repairKeys } from './game/rebind.js';
import { readNumber, readValue, saveValue } from './storage.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCode = { keyboard: (code) => typeof code === 'string' && code !== '', gamepad: Number.isInteger };
const DRIVING = { keyboard: ['throttle', 'brake', 'left', 'right', 'handbrake', 'nitro', 'interact', 'restart', 'map', 'view', 'sorrow'], gamepad: ['throttle', 'brake', 'handbrake', 'nitro', 'interact', 'restart', 'map', 'view', 'sorrow'] };
const listeners = [];
const changed = () => listeners.forEach((listener) => listener());
export const onSettingsChange = (listener) => listeners.push(listener);

const AUTO = 'auto';
const levels = Object.keys(data.graphics);
export const qualities = [AUTO, ...levels];
let quality = readValue('quality', '');
// What the game chose for this computer the last time.
let autoLevel = readValue('autoLevel', '');
if (!levels.includes(autoLevel)) [autoLevel] = levels;
let scale = 1;
if (!qualities.includes(quality)) [quality] = qualities;
// Players who ask their system for less motion start without shake.
let shake = clamp(readNumber('shake', calm ? 0 : 1), 0, 1);
const views = Object.keys(data.camera.views);
let view = readValue('view', '');
if (!views.includes(view)) [view] = views;
let sorrow = readValue('sorrow', data.effects.sorrow.on) !== false;
const own = {}; // Keys changed by the player, by device.
let keys;

const defaults = (device) => Object.fromEntries(DRIVING[device].map((action) => [action, [data.controls[device][action]].flat()]));
function readKeys() {
  keys = Object.fromEntries(Object.keys(DRIVING).map((device) => [device, own[device] ?? defaults(device)]));
}
for (const device of Object.keys(DRIVING)) own[device] = repairKeys(readValue(device, null), defaults(device), isCode[device]);
readKeys();
onDataChange('controls', readKeys);

export const settings = {
  get quality() {
    return quality;
  },
  set quality(name) {
    quality = name;
    saveValue('quality', name);
    changed();
  },
  get graphics() {
    return data.graphics[quality === AUTO ? autoLevel : quality];
  },
  get isAuto() {
    return quality === AUTO;
  },
  // The level that counts while the quality is automatic.
  get autoLevel() {
    return autoLevel;
  },
  set autoLevel(name) {
    autoLevel = name;
    saveValue('autoLevel', name);
    changed();
  },
  // Takes the next lower level, if there is one.
  lowerLevel() {
    const next = levels[levels.indexOf(autoLevel) + 1];
    if (next) this.autoLevel = next;
    return Boolean(next);
  },
  // The share of the pixels across and down that are drawn. The last step of the picture
  // fills the whole screen from them.
  get resolution() {
    return this.graphics.resolution * (quality === AUTO ? scale : 1);
  },
  set scale(value) {
    scale = value;
  },
  get shake() {
    return shake;
  },
  set shake(value) {
    shake = value;
    saveValue('shake', value);
  },
  // The camera while driving.
  get view() {
    return view;
  },
  nextView() {
    view = views[(views.indexOf(view) + 1) % views.length];
    saveValue('view', view);
  },
  // Whether drifting brings the slow music, the slow motion, the rain and the grey picture.
  get sorrow() {
    return sorrow;
  },
  set sorrow(value) {
    sorrow = value;
    saveValue('sorrow', value);
    changed();
  },
  // Codes by action for 'keyboard' or 'gamepad'.
  keys: (device) => keys[device],
  // Keys that open the menu stay as they are, so nobody locks themselves out.
  setKey(device, action, code) {
    if ([data.controls[device].menu].flat().includes(code)) return;
    own[device] = rebind(keys[device], action, code);
    saveValue(device, own[device]);
    readKeys();
    changed();
  },
  resetKeys() {
    for (const device of Object.keys(DRIVING)) {
      own[device] = undefined;
      saveValue(device, null);
    }
    readKeys();
    changed();
  },
};
