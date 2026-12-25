// The player's own cars: those of the garage in the main menu, or those of a
// saved game.
import { readValue, saveValue } from '../storage.js';

const KEY = 'garage';
export const NAME_LENGTH = 18;

// `standard` makes the look a new car of a vehicle starts with, `choices` lists
// the variants of every slot for each vehicle, the first being the default one, `names` the finishes and patterns, `ranges` the limits of the
// stance and `mayMiss` the colours that can be left out. `read` and `save` say
// where the cars are kept.
export function createGarage({ max, standard, choices, names, ranges, mayMiss = [], cleanPlate, read = () => readValue(KEY, {}), save = (value) => saveValue(KEY, value) }) {
  // Parts and colours that no longer exist fall back to the standard ones.
  function repair(look) {
    const vehicle = Object.hasOwn(choices, look?.vehicle ?? '') ? look.vehicle : Object.keys(choices)[0];
    const { parts, colors, stance, ...rest } = standard(vehicle);
    for (const slot of Object.keys(parts)) if (choices[vehicle][slot].includes(look?.parts?.[slot])) parts[slot] = look.parts[slot];
    for (const name of Object.keys(colors)) {
      const color = look?.colors?.[name];
      if (/^#[0-9a-f]{6}$/i.test(color) || (color === 'none' && mayMiss.includes(name))) colors[name] = color;
    }
    // Cars from before the axles had a camber each.
    const { camber } = look?.stance ?? {};
    if (camber !== undefined) look = { ...look, stance: { frontCamber: camber, rearCamber: camber, ...look.stance } };
    for (const [name, { min, max }] of Object.entries(ranges)) if (Number.isFinite(look?.stance?.[name])) stance[name] = Math.min(max, Math.max(min, look.stance[name]));
    for (const [name, list] of Object.entries(names)) if (list.includes(look?.[name])) rest[name] = look[name];
    if (typeof look?.plate === 'string') rest.plate = cleanPlate(look.plate).trim();
    // Parts bought in the story, as "slot variant".
    const bought = Array.isArray(look?.bought) ? look.bought.filter((name) => typeof name === 'string') : [];
    return { vehicle, parts, colors, stance, ...rest, ...(bought.length && { bought }) };
  }

  const stored = read() ?? {};
  const cars = [];
  for (const car of Array.isArray(stored.cars) ? stored.cars : []) {
    if (!car || typeof car !== 'object' || cars.length === max) continue;
    const number = Number.isInteger(car.number) && car.number > 0 ? car.number : cars.length + 1;
    cars.push({ number, name: typeof car.name === 'string' ? car.name.slice(0, NAME_LENGTH) : '', ...repair(car) });
  }
  let selected = Number.isInteger(stored.selected) && cars[stored.selected] ? stored.selected : 0;

  const write = () => save({ cars, selected });
  function add(car) {
    // Unnamed cars are told apart by the first free number.
    let number = 1;
    while (cars.some((other) => other.number === number)) number++;
    selected = cars.push({ ...car, number }) - 1;
    write();
  }

  return {
    cars,
    get selected() {
      return selected;
    },
    // The car chosen last. Nothing before the garage was opened once.
    get current() {
      return cars[selected];
    },
    get full() {
      return cars.length >= max;
    },
    select(index) {
      if (index === selected) return;
      selected = index;
      write();
    },
    // The look a new car of this vehicle would have.
    fresh: (vehicle) => repair({ vehicle }),
    create: (vehicle) => add({ name: '', ...repair({ vehicle }) }),
    copy() {
      const { name, ...look } = cars[selected];
      // "Night" is followed by "Night 2" and "Night 3".
      const base = name.replace(/ \d+$/, '');
      let copy = name;
      for (let i = 2; copy && cars.some((car) => car.name === copy); i++) copy = `${base.slice(0, NAME_LENGTH - ` ${i}`.length)} ${i}`;
      add({ name: copy, ...repair(look) });
    },
    remove(index = selected) {
      cars.splice(index, 1);
      if (index <= selected) selected = Math.max(0, selected - 1);
      write();
    },
    rename(name) {
      cars[selected].name = name.trim().slice(0, NAME_LENGTH);
      write();
    },
    change(look) {
      Object.assign(cars[selected], repair(look));
      write();
    },
  };
}
