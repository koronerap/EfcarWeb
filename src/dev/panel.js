// Developer panel, only present while running `npm start`. F2 opens it.
// Every value found in src/data gets a control, so new settings appear by themselves.
import { vehicle } from '../game/vehicles.js';
import './panel.css';
import { data, notifyDataChange } from '../data/index.js';

// Values baked in when the page loads.
const RELOAD_ONLY = ['audio.buffer', 'audio.meter', 'audio.links'];
const label = (key) => key.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
const element = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};

async function save(file, path, value, status) {
  try {
    const response = await fetch('/__data', { method: 'POST', body: JSON.stringify({ file, path, value }) });
    if (!response.ok) throw new Error(await response.text());
    status.textContent = `Saved to ${file}.json`;
  } catch (error) {
    status.textContent = `Not saved: ${error.message}`;
  }
}

function numberControl(value, change, commit) {
  const size = Math.abs(value) || 1;
  const step = 10 ** Math.floor(Math.log10(size) - 1);
  const range = element('input', { type: 'range', min: value < 0 ? -size * 3 : 0, max: size * 3, step: step / 10 });
  const number = element('input', { type: 'number', step });
  range.value = number.value = value;
  const link = (from, to) => {
    from.addEventListener('input', () => {
      if (!Number.isFinite(from.valueAsNumber)) return;
      to.value = from.value;
      change(from.valueAsNumber);
    });
    from.addEventListener('change', () => Number.isFinite(from.valueAsNumber) && commit(from.valueAsNumber));
  };
  link(range, number);
  link(number, range);
  return [range, number];
}

function textControl(value, change, commit) {
  const isColor = /^#[0-9a-f]{6}$/i.test(value);
  const input = element('input', { type: isColor ? 'color' : 'text', value });
  if (isColor) input.addEventListener('input', () => change(input.value));
  input.addEventListener('change', () => {
    change(input.value);
    commit(input.value);
  });
  return [input];
}

function choiceControl(value, change, commit, options) {
  const input = element('select', {}, ...options.map((option) => element('option', { value: option, textContent: label(option) })));
  input.value = value;
  input.addEventListener('change', () => {
    change(input.value);
    commit(input.value);
  });
  return [input];
}

function switchControl(value, change, commit) {
  const input = element('input', { type: 'checkbox', checked: value });
  input.addEventListener('change', () => {
    change(input.checked);
    commit(input.checked);
  });
  return [input];
}

function listControl(value, change, commit) {
  const input = element('input', { type: 'text', value: value.join(', ') });
  input.addEventListener('change', () => {
    const items = input.value.split(',').map((item) => item.trim()).filter(Boolean);
    const numeric = value.length > 0 && value.every((item) => typeof item === 'number');
    const next = numeric ? items.map(Number) : items;
    if (numeric && next.some(Number.isNaN)) return;
    change(next);
    commit(next);
  });
  return [input];
}

export function createPanel({ renderer, preview, first = 'driving', readLines, showShot, choices = {} }) {
  const status = element('p', { role: 'status' });
  const readout = element('p', { className: 'readout' });
  const tabs = element('nav');
  const fields = element('div', { className: 'fields' });
  const panel = element('aside', { hidden: true }, readout, tabs, fields, status);
  panel.dataset.devPanel = '';
  document.body.append(panel);

  function build(file, node, path) {
    return Object.entries(node).flatMap(([key, value]) => {
      const here = [...path, key];
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        const note = RELOAD_ONLY.includes([file, ...here].join('.')) ? ' (after reload)' : '';
        return [element('h3', { textContent: label(key) + note }), ...build(file, value, here)];
      }
      const change = (next) => {
        node[key] = next;
        notifyDataChange(file);
      };
      const commit = (next) => save(file, here, next, status);
      // `choices` lists the allowed values of a setting, such as car.parts.hood.
      const options = choices[[file, ...here].join('.')];
      const create = options ? choiceControl : Array.isArray(value) ? listControl : typeof value === 'boolean' ? switchControl : typeof value === 'number' ? numberControl : textControl;
      return [element('label', {}, element('span', { textContent: label(key) }), ...create(value, change, commit, options))];
    });
  }

  // Holds the weather at a chosen level without drifting. Never saved.
  function weatherPreview() {
    const range = element('input', { type: 'range', min: 0, max: 1, step: 0.01 });
    range.value = preview.mood ?? 0;
    range.addEventListener('input', () => (preview.mood = range.valueAsNumber));
    const release = element('button', { type: 'button', textContent: 'Follow drift', onclick: () => ((preview.mood = null), (range.value = 0)) });
    return [element('label', {}, element('span', { textContent: 'Preview mood' }), range, release)];
  }

  // The story has hundreds of values, so only the chosen shot is listed.
  let shotShown = '';
  function storyFields() {
    const { scenes, ...rest } = data.story;
    const choice = element('select', {}, element('option', { value: '', textContent: 'Every scene' }));
    for (const [scene, { shots }] of Object.entries(scenes)) {
      const names = Object.keys(shots).map((shot) => element('option', { value: `${scene}.${shot}`, textContent: label(shot) }));
      choice.append(element('optgroup', { label: label(scene) }, ...names));
    }
    choice.value = shotShown;
    choice.addEventListener('change', () => {
      shotShown = choice.value;
      show('story');
    });
    const picker = element('label', {}, element('span', { textContent: 'Shot' }), choice);
    if (!shotShown) {
      const general = Object.entries(scenes).flatMap(([name, { shots, ...scene }]) => [element('h3', { textContent: label(name) }), ...build('story', scene, ['scenes', name])]);
      return [picker, ...general, ...build('story', rest, [])];
    }
    const [scene, shot] = shotShown.split('.');
    const play = (repeat) => () => showShot(scene, shot, repeat);
    const buttons = element('label', {}, element('button', { type: 'button', textContent: 'Play from here', onclick: play(false) }), element('button', { type: 'button', textContent: 'Repeat this shot', onclick: play(true) }));
    return [picker, buttons, ...build('story', scenes[scene].shots[shot], ['scenes', scene, 'shots', shot])];
  }

  // Only the settings of the chosen vehicle or event are listed.
  const picked = {};
  function pickedFields(file, title, items, path = []) {
    const names = Object.keys(items);
    if (!names.includes(picked[file])) [picked[file]] = names;
    const choice = element('select', {}, ...names.map((name) => element('option', { value: name, textContent: label(name) })));
    choice.value = picked[file];
    choice.addEventListener('change', () => {
      picked[file] = choice.value;
      show(file);
    });
    return [element('label', {}, element('span', { textContent: title }), choice), ...build(file, items[picked[file]], [...path, picked[file]])];
  }
  function eventFields() {
    const { list, ...rest } = data.events;
    return [...pickedFields('events', 'Event', list, ['list']), ...build('events', rest, [])];
  }

  function cameraFields() {
    const { views, ...rest } = data.camera;
    return [...pickedFields('camera', 'View', views, ['views']), ...build('camera', rest, [])];
  }

  // One road is listed at a time, since the town has many.
  function mapFields() {
    const { roads, ...rest } = data.map;
    return [...pickedFields('map', 'Road', roads, ['roads']), ...build('map', rest, [])];
  }

  // Somebody on the seat beside the driver, in any drive. Never saved.
  function passengerFields() {
    const { list, vehicles, ...rest } = data.passengers;
    // Only the seat of the vehicle being driven.
    const seat = build('passengers', vehicles, ['vehicles'])[Object.keys(vehicles).indexOf(vehicle.name)];
    const choice = element('select', {}, element('option', { value: '', textContent: 'Nobody' }), ...Object.keys(list).map((name) => element('option', { value: name, textContent: label(name) })));
    choice.value = preview.passenger;
    choice.addEventListener('change', () => (preview.passenger = choice.value));
    return [element('label', {}, element('span', { textContent: 'Preview passenger' }), choice), element('h3', { textContent: 'Shift in this vehicle' }), seat, ...pickedFields('passengers', 'Passenger', list, ['list']), ...build('passengers', rest, [])];
  }

  // The things of the flat on the roof, in any drive. Never saved. Only the chosen
  // thing and the vehicle being driven are listed.
  function loadFields() {
    const { things, spots, ...rest } = data.load;
    const tied = element('input', { type: 'checkbox', checked: Boolean(preview.load) });
    tied.addEventListener('change', () => (preview.load = tied.checked));
    const { [vehicle.name]: spot } = spots;
    const here = spot ? [element('h3', { textContent: 'On this vehicle' }), ...build('load', spot, ['spots', vehicle.name])] : [];
    return [element('label', {}, element('span', { textContent: 'Preview load' }), tied), ...here, ...pickedFields('load', 'Thing', things, ['things']), ...build('load', rest, [])];
  }

  const special = { load: preview && loadFields, passengers: preview && passengerFields, camera: cameraFields, story: showShot && storyFields, vehicles: () => pickedFields('vehicles', 'Vehicle', data.vehicles), interiors: () => pickedFields('interiors', 'Vehicle', data.interiors), events: eventFields, callers: () => pickedFields('callers', 'Caller', data.callers), map: mapFields };
  function show(file) {
    for (const tab of tabs.children) tab.ariaPressed = String(tab.dataset.file === file);
    fields.replaceChildren(...(['atmosphere', 'effects'].includes(file) && preview ? weatherPreview() : []), ...(special[file]?.() ?? build(file, data[file], [])));
    fields.scrollTop = 0;
  }
  for (const file of Object.keys(data)) {
    const tab = element('button', { type: 'button', textContent: label(file), onclick: () => show(file) });
    tab.dataset.file = file;
    tabs.append(tab);
  }

  addEventListener('keydown', (event) => {
    if (event.code !== 'F2') return;
    event.preventDefault();
    panel.hidden = !panel.hidden;
    if (!panel.hidden && !fields.children.length) show(first);
  });

  // Hand the keyboard back to the car after a slider is used.
  panel.addEventListener('change', (event) => event.target.type === 'range' && event.target.blur());

  let frames = 0;
  const count = () => {
    frames++;
    requestAnimationFrame(count);
  };
  count();
  const period = 250;
  setInterval(() => {
    const rate = Math.round((frames * 1000) / period);
    frames = 0;
    if (panel.hidden) return;
    readout.textContent = [
      `${rate} fps`,
      ...readLines(),
      `${renderer.info.render.calls} draws`,
    ].join('   ');
  }, period);
}
