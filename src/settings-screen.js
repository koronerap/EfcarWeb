// The settings menus for display, controls and language.
import { data } from './data/index.js';
import { codeName } from './control-labels.js';
import { language, languages, onLanguageChange, setLanguage, t } from './i18n.js';
import { onSettingsChange, qualities, settings } from './settings.js';

const PRESSED = 0.5;
const rows = { throttle: 'throttle', brake: 'brake', left: 'steerLeft', right: 'steerRight', handbrake: 'handbrake', nitro: 'nitro', interact: 'interact', restart: 'restart', map: 'map', view: 'view', sorrow: 'sorrow' };
const element = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};

export function createSettingsScreen(ui) {
  let listening; // The key being changed: { device, action, button, released }.

  function drawControls() {
    ui.keyRows.replaceChildren(
      ...Object.entries(rows).map(([action, label]) => {
        const cells = ['keyboard', 'gamepad'].map((device) => {
          if (!settings.keys(device)[action]) return element('td', { textContent: t('leftStick') });
          const button = element('button', { type: 'button', textContent: codeName(device, action) });
          button.ariaLabel = `${t(label)}: ${button.textContent}`;
          button.addEventListener('click', () => listen(device, action, button));
          button.dataset.cell = `${device} ${action}`;
          return element('td', {}, button);
        });
        return element('tr', {}, element('th', { textContent: t(label) }), ...cells);
      }),
    );
  }

  function listen(device, action, button) {
    stop();
    listening = { device, action, button, released: false };
    button.classList.add('listening');
    button.textContent = t(device === 'gamepad' ? 'pressButton' : 'pressKey');
  }

  // Ends listening, with the new key if there is one.
  function stop(code) {
    if (!listening) return;
    const { device, action, button } = listening;
    listening = undefined;
    if (code !== undefined) settings.setKey(device, action, code);
    drawControls();
    ui.keyRows.querySelector(`[data-cell="${button.dataset.cell}"]`).focus({ preventScroll: true });
  }

  // Comes before every other key listener, so the new key does nothing else.
  addEventListener(
    'keydown',
    (event) => {
      if (!listening) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat) return;
      if (event.code === 'Escape') stop();
      else if (listening.device === 'keyboard' && event.code && !/^(Control|Alt|Meta)/.test(event.code)) stop(event.code);
    },
    true,
  );
  addEventListener('pointerdown', () => stop(), true);
  addEventListener('blur', () => stop());

  // `onPick` changes a setting, `isOn` tells whether a choice is the current one.
  function choices(box, items, isOn, onPick) {
    const show = () => {
      for (const button of box.children) button.ariaPressed = String(isOn(button.dataset.value));
    };
    for (const { value, ...properties } of items) {
      const button = element('button', { type: 'button', ...properties });
      button.dataset.value = value;
      button.addEventListener('click', () => {
        onPick(value);
        show();
      });
      box.append(button);
    }
    show();
    onSettingsChange(show); // A key may have changed it.
  }
  choices(ui.languages, languages.map(({ tag, name }) => ({ value: tag, lang: tag, textContent: name })), (tag) => tag === language, setLanguage);
  choices(ui.qualities, qualities.map((name) => ({ value: name })), (name) => name === settings.quality, (name) => (settings.quality = name));
  choices(ui.sorrowChoices, ['on', 'off'].map((value) => ({ value })), (value) => (value === 'on') === settings.sorrow, (value) => (settings.sorrow = value === 'on'));
  function translate() {
    for (const button of ui.sorrowChoices.children) button.textContent = t(button.dataset.value);
    for (const button of ui.qualities.children) button.textContent = t(`quality${button.dataset.value[0].toUpperCase()}${button.dataset.value.slice(1)}`);
    drawControls();
  }
  translate();
  onLanguageChange(translate);

  ui.shake.value = settings.shake;
  ui.shake.addEventListener('input', () => (settings.shake = ui.shake.valueAsNumber));
  ui.resetKeys.addEventListener('click', () => {
    settings.resetKeys();
    drawControls();
  });

  return {
    drawControls,
    // One frame of the controller. While it returns true, its buttons belong to
    // the key being changed and must not move the menu.
    listen(pad) {
      if (!listening) return false;
      const down = pad ? pad.buttons.findIndex(({ value }) => value > PRESSED) : -1;
      // The press that opened this has to end first.
      if (down < 0) listening.released = true;
      else if (listening.released) {
        const { menu, back } = data.controls.gamepad;
        const cancels = down === menu || (listening.device === 'keyboard' && down === back);
        if (cancels) stop();
        else if (listening.device === 'gamepad') stop(down);
      }
      return true;
    },
  };
}
