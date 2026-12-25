// Merges keyboard and gamepad into one driving input.
import { data } from '../data/index.js';
import { settings } from '../settings.js';
import { clamp } from './math.js';

const pressed = new Set();
const buttonWasDown = {};
// Game time a handbrake tap still counts for, so a tap between two frames is not lost.
let tapLeft = 0;
let device = 'keyboard';
// The one used last: keyboard or gamepad.
export const currentDevice = () => device;

function actionFor(code) {
  if (data.controls.keyboard.menu.includes(code)) return 'menu';
  const keys = settings.keys('keyboard');
  return Object.keys(keys).find((action) => keys[action].includes(code));
}
const key = (action) => (settings.keys('keyboard')[action].some((code) => pressed.has(code)) ? 1 : 0);

// `onPress` holds what to do by action, for keys that do something once.
export function listenForInput({ isDriving, onMenu, onPress }) {
  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('[data-dev-panel]')) return;
    device = 'keyboard';
    const action = actionFor(event.code);
    if (!action) return;
    if (action === 'menu') {
      if (!event.repeat) onMenu();
    } else if (onPress[action]) {
      if (!event.repeat && event.target.type !== 'text') onPress[action]();
    } else if (isDriving()) {
      event.preventDefault();
      pressed.add(event.code);
      if (action === 'handbrake' && !event.repeat) tapLeft = data.controls.handbrakeTapSeconds;
    }
  });
  addEventListener('keyup', (event) => pressed.delete(event.code));
  addEventListener('blur', releaseKeys);
}

export const currentPad = () => navigator.getGamepads().find((item) => item?.connected && item.mapping === 'standard');

export function readInput({ onMenu, onPress }, dt) {
  const { gamepad: tuning } = data.controls;
  const keys = settings.keys('gamepad');
  const pad = currentPad();
  const value = (index) => pad?.buttons[index]?.value ?? 0;
  const button = (action) => Math.max(...keys[action].map(value));

  for (const [action, run] of Object.entries({ menu: onMenu, ...onPress })) {
    const down = (action === 'menu' ? value(tuning.menu) : button(action)) > 0.5;
    if (down && !buttonWasDown[action]) run();
    buttonWasDown[action] = down;
  }

  if (pad && (pad.buttons.some((item) => item.value > 0.5) || pad.axes.some((amount) => Math.abs(amount) > 0.5))) device = 'gamepad';

  const axis = pad?.axes[tuning.steerAxis] ?? 0;
  const stick = Math.abs(axis) < tuning.deadzone ? 0 : (Math.abs(axis) - tuning.deadzone) / (1 - tuning.deadzone) * Math.sign(axis);
  const tapped = tapLeft > 0;
  tapLeft = Math.max(0, tapLeft - dt);
  return {
    throttle: Math.max(key('throttle'), button('throttle')),
    brake: Math.max(key('brake'), button('brake')),
    // Steering is positive to the left, sticks are positive to the right.
    steer: clamp(key('left') - key('right') - stick, -1, 1),
    handbrake: tapped || Boolean(key('handbrake')) || button('handbrake') > 0.5,
    nitro: Boolean(key('nitro')) || button('nitro') > 0.5,
  };
}

export function releaseKeys() {
  pressed.clear();
  tapLeft = 0;
}
