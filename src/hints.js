// Shows the move the tutorial is teaching, with the keys of the device in use.
import checkIcon from 'lucide-static/icons/check.svg?raw';
import { controlName } from './control-labels.js';
import { currentDevice } from './game/input.js';
import { language, t } from './i18n.js';
import { onSettingsChange } from './settings.js';

const actions = { throttle: ['throttle'], drift: ['steer', 'handbrake'], chain: ['throttle', 'steer'], nearWall: [], nitro: ['nitro'], map: ['map'], view: ['view'], stop: ['brake'], stopHere: ['brake'], listen: ['steer', 'handbrake'] };
const gauges = { nearWall: 'nearWall', nitro: 'nitroGauge', map: 'map' }; // What a hint talks about.

export function createHints(ui) {
  let shown = '';
  onSettingsChange(() => (shown = 'old')); // The keys may be others now.
  return {
    update(tutorial) {
      const hint = tutorial?.hint;
      const state = hint ? [hint, tutorial.done, currentDevice(), language].join() : '';
      if (state === shown) return;
      shown = state;
      ui.hintBox.hidden = !hint;
      for (const [name, id] of Object.entries(gauges)) ui[id].classList.toggle('pointed', name === hint && !tutorial.done);
      if (!hint) return;
      ui.hintBox.classList.toggle('done', tutorial.done);
      const keys = actions[hint].flatMap((action) => controlName(action, currentDevice()));
      ui.hintKeys.replaceChildren(...keys.map((name) => Object.assign(document.createElement('kbd'), { textContent: name })));
      if (tutorial.done) ui.hintKeys.innerHTML = checkIcon;
      ui.hintText.textContent = t(`teach${hint[0].toUpperCase()}${hint.slice(1)}`);
    },
  };
}
