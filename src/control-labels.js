// Names of keys and controller buttons.
import { t } from './i18n.js';
import { settings } from './settings.js';

// The standard gamepad layout, by button index.
const buttons = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3'];
const pads = { 12: 'keyUp', 13: 'keyDown', 14: 'keyLeft', 15: 'keyRight' };
const named = { Space: 'space', ArrowUp: 'keyUp', ArrowDown: 'keyDown', ArrowLeft: 'keyLeft', ArrowRight: 'keyRight' };

// The letters printed on this keyboard, where the browser can tell.
let layout;
navigator.keyboard?.getLayoutMap?.().then((map) => (layout = map), () => {});

export function keyName(code, siblings = []) {
  if (named[code]) return t(named[code]);
  const [, name, side] = /^(\w+?)(Left|Right)$/.exec(code) ?? [];
  if (name && !name.startsWith('Bracket')) {
    // Either side works, so the side does not matter.
    if (siblings.includes(`${name}${side === 'Left' ? 'Right' : 'Left'}`)) return name;
    return t(side === 'Left' ? 'leftKey' : 'rightKey', { name });
  }
  const printed = layout?.get(code);
  return printed ? printed.toLocaleUpperCase(document.documentElement.lang) : code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}
export const buttonName = (index) => (pads[index] ? t(pads[index]) : buttons[index] ?? String(index));

export function codeName(device, action) {
  const codes = settings.keys(device)[action];
  return device === 'gamepad' ? buttonName(codes[0]) : keyName(codes[0], codes);
}

// What to press for an action, as a list of names. Steering needs two keys.
export function controlName(action, device) {
  if (action === 'steer') return device === 'gamepad' ? [t('leftStick')] : ['left', 'right'].map((side) => codeName(device, side));
  return [codeName(device, action)];
}
