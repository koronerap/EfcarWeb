// The garage menus: the list of cars, one car, its parts and its colours. The
// shops of the story use the same menus, where things cost money.
// Moving over a part or colour shows it on the car, choosing it keeps it.
import checkIcon from 'lucide-static/icons/check.svg?raw';
import moneyIcon from 'lucide-static/icons/coins.svg?raw';
import copyIcon from 'lucide-static/icons/copy.svg?raw';
import deleteIcon from 'lucide-static/icons/trash-2.svg?raw';
import noneIcon from 'lucide-static/icons/ban.svg?raw';
import plusIcon from 'lucide-static/icons/plus.svg?raw';
import { data } from '../data/index.js';
import { formatNumber, t } from '../i18n.js';
import { shopTitle } from '../event-card.js';
import { PLATE_LENGTH, cleanPlate } from '../game/number-plate.js';
import { lookPrice, partPrice, partsOwned, sellPrice } from './prices.js';
import { NAME_LENGTH } from './store.js';

const SWATCHES_PER_ROW = 12;
// The colours of the car, and those of its light and smoke.
const PAINTS = ['paint', 'finish', 'patternShape', 'pattern', 'rim', 'glass', 'caliper'];
const LIGHTS = ['neon', 'headlight', 'flame', 'smoke'];
// Tiles that open a list of pictures instead of colours.
const LISTS = { finish: ['finish', 'finishes'], patternShape: ['pattern', 'patterns'] };
const capital = (name) => name[0].toUpperCase() + name.slice(1);
const slotName = (slot) => t(`slot${capital(slot)}`);
const variantName = (variant) => t(`variant${capital(variant)}`);
const vehicleName = (vehicle) => t(`vehicle${capital(vehicle)}`);

function tile(text, content, { worn = false, price = '', onShow, onPick }) {
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  const face = document.createElement('i');
  face.append(content);
  if (worn) face.insertAdjacentHTML('beforeend', `<b class="worn">${checkIcon}</b>`);
  button.append(face, Object.assign(document.createElement('span'), { textContent: text }));
  if (price) button.lastChild.append(price);
  if (onShow) button.addEventListener('choose', onShow);
  button.addEventListener('click', onPick);
  return button;
}
const picture = (src) => Object.assign(document.createElement('img'), { src, alt: '', draggable: false });
const icon = (svg) => document.createRange().createContextualFragment(svg);
function colour(value) {
  if (value === 'none') return icon(noneIcon);
  const face = Object.assign(document.createElement('b'), { className: 'colour' });
  face.style.background = value;
  return face;
}

export function createGarageScreen(ui, { model, photos, camera, menu, onDrive }) {
  ui.copyCar.innerHTML = copyIcon;
  ui.deleteCar.innerHTML = deleteIcon;
  ui.carName.maxLength = NAME_LENGTH;
  ui.plateText.maxLength = PLATE_LENGTH;
  let garage; // The cars shown now.
  let shop; // The shop they are shown in: { name, money, pay, earn, onLeave }.
  let slot = Object.keys(data.car.parts)[0];
  let paint = 'paint';

  // Bought cars are known by what they are, those of the free garage by a number.
  const carName = ({ name, number, vehicle }) => name || (shop ? vehicleName(vehicle) : t('carNumber', { number }));
  const partPicture = (name, variant) => (variant === 'none' ? icon(noneIcon) : picture(photos.part(garage.current.vehicle, name, variant)));
  function changed(change) {
    const { current } = garage;
    return { ...current, ...change, parts: { ...current.parts, ...change.parts }, colors: { ...current.colors, ...change.colors } };
  }
  function show(view, change = {}) {
    model.dress(changed(change));
    model.showFlames(view === 'flame');
    camera.look(view);
  }
  // The price below the name of a tile. Nothing where things are free.
  function tag(price, short = price > shop?.money()) {
    if (!shop || !price) return '';
    const box = Object.assign(document.createElement('em'), { className: short ? 'price short' : 'price', innerHTML: moneyIcon });
    box.append(formatNumber(price));
    return box;
  }
  function showBalance() {
    ui.balance.hidden = !shop;
    if (!shop) return;
    ui.balance.innerHTML = moneyIcon;
    ui.balance.append(formatNumber(shop.money()));
  }
  function pay(price) {
    if (!shop || !price) return true;
    const paid = shop.pay(price);
    showBalance();
    if (!paid) {
      ui.balance.getAnimations().forEach((animation) => animation.cancel());
      ui.balance.animate([0, -7, 7, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)`, color: '#ff8d80' })), 380);
    }
    return paid;
  }
  function keep(change, price) {
    if (!pay(price)) return;
    garage.change(changed(change));
    menu.back();
  }

  // Every screen is drawn when it opens and when the player comes back to it.
  function cars(picking) {
    ui.garageTitle.textContent = shop ? shopTitle(shop.name) : t(picking ? 'pickCar' : 'garage');
    const tiles = garage.cars.map((car, index) =>
      tile(carName(car), picture(photos.car(car)), {
        onShow() {
          garage.select(index);
          show('overview');
        },
        onPick() {
          garage.select(index);
          if (picking) onDrive();
          else menu.open('car', { enter: oneCar });
        },
      }),
    );
    if (!picking && !shop && !garage.full) {
      tiles.push(tile(t('newCar'), icon(plusIcon), { onPick: () => menu.open('options', { enter: vehicles }) }));
    }
    menu.fill(ui.carStrip, tiles);
    return tiles[garage.selected];
  }

  // The first choice of a new car, or what the dealer has.
  function vehicles() {
    ui.optionsTitle.textContent = shop ? shopTitle(shop.name) : t('pickVehicle');
    ui.buyAsk.hidden = true;
    ui.optionsLine.hidden = false;
    const tiles = Object.keys(data.vehicles).map((name) => {
      const look = garage.fresh(name);
      return tile(vehicleName(name), picture(photos.car(look)), {
        price: tag(data.shops.vehicles[name]),
        onShow() {
          ui.buyAsk.hidden = true;
          model.dress(look);
          camera.look('overview');
        },
        onPick() {
          if (shop) return askBuy(name);
          garage.create(name);
          menu.open('car', { replace: true, enter: oneCar });
        },
      });
    });
    // The last car stays with the player, so there is nothing to sell then.
    const sells = shop && garage.cars.length > 1;
    if (sells) {
      tiles.unshift(tile(t('myCars'), picture(photos.car(garage.current)), {
        onShow() {
          ui.buyAsk.hidden = true;
          show('overview');
        },
        onPick: openOwnCars,
      }));
    }
    menu.fill(ui.optionStrip, tiles);
    return tiles[sells ? 1 : 0];
  }

  // The dealer's question and what happens on a yes.
  let agreed;
  function ask(text, yes, action) {
    agreed = action;
    ui.askText.textContent = text;
    ui.agree.textContent = t(yes);
    ui.buyAsk.hidden = false;
    ui.agree.focus();
  }
  function askBuy(name) {
    const price = data.shops.vehicles[name];
    if (price > shop.money()) return pay(Infinity);
    if (garage.full) return ask(t('garageFull'), 'myCars', openOwnCars);
    ask(t('askBuy', { car: vehicleName(name), price: formatNumber(price) }), 'buy', () => {
      if (!pay(price)) return;
      garage.create(name);
      shop.onLeave();
    });
  }

  // The player's cars with what the dealer pays for them.
  const openOwnCars = () => menu.open('options', { enter: ownCars });
  function ownCars() {
    ui.optionsTitle.textContent = t('myCars');
    ui.buyAsk.hidden = ui.optionsLine.hidden = true;
    const tiles = garage.cars.map((car, index) => {
      const price = sellPrice(data.shops, car);
      const name = carName(car);
      return tile(name, picture(photos.car(car)), {
        worn: index === garage.selected,
        price: tag(price, false),
        onShow() {
          ui.buyAsk.hidden = true;
          model.dress(car);
          camera.look('overview');
        },
        onPick: () => ask(t('askSell', { car: name, price: formatNumber(price) }), 'sell', () => {
          garage.remove(index);
          shop.earn(price);
          showBalance();
          if (garage.cars.length < 2) return menu.back();
          menu.select(ownCars());
        }),
      });
    });
    menu.fill(ui.optionStrip, tiles);
    return tiles[garage.selected];
  }

  function askDelete(asking) {
    ui.carAsk.hidden = !asking;
    ui.carTools.hidden = asking;
    (asking ? ui.keepCar : ui.deleteCar).focus();
  }

  function oneCar() {
    photos.prepare(garage.current.vehicle);
    ui.carName.value = garage.current.name;
    ui.carName.placeholder = carName({ ...garage.current, name: '' });
    ui.carAsk.hidden = true;
    ui.carTools.hidden = false;
    ui.copyCar.hidden = Boolean(shop) || garage.full;
    ui.deleteCar.hidden = Boolean(shop) || garage.cars.length < 2;
    show('overview');
    return ui.driveCar;
  }

  function parts() {
    const { parts: worn } = garage.current;
    const slots = Object.keys(worn);
    const tiles = slots.map((name) =>
      tile(slotName(name), partPicture(name, worn[name]), {
        onShow: () => show(name),
        onPick() {
          slot = name;
          menu.open('options', { enter: options });
        },
      }),
    );
    menu.fill(ui.partStrip, tiles);
    return tiles[slots.indexOf(slot)];
  }

  function options() {
    ui.optionsTitle.textContent = slotName(slot);
    ui.buyAsk.hidden = ui.optionsLine.hidden = true;
    const worn = garage.current.parts[slot];
    const variants = model.choices(garage.current.vehicle)[slot];
    const tiles = variants.map((variant) => {
      const change = { parts: { [slot]: variant } };
      const price = shop && partPrice(data.shops, garage.current, slot, variant);
      const bought = shop && { bought: partsOwned(garage.current, slot, variant) };
      return tile(variantName(variant), partPicture(slot, variant), { worn: variant === worn, price: tag(price), onShow: () => show(slot, change), onPick: () => keep({ ...change, ...bought }, price) });
    });
    menu.fill(ui.optionStrip, tiles);
    return tiles[variants.indexOf(worn)];
  }

  function paints(group) {
    const { colors, pattern } = garage.current;
    ui.paintsTitle.textContent = t(group === LIGHTS ? 'lights' : 'paintAndColors');
    const names = group.filter((name) => name !== 'pattern' || pattern !== 'none');
    const tiles = names.map((name) =>
      tile(t(`color${capital(name)}`), LISTS[name] ? picture(photos.car(garage.current)) : colour(colors[name]), {
        onShow: () => show(name),
        onPick() {
          paint = name;
          if (LISTS[name]) menu.open('options', { enter: () => looks(name) });
          else menu.open('swatches', { enter: swatches });
        },
      }),
    );
    menu.fill(ui.paintStrip, tiles);
    return tiles[names.indexOf(paint)];
  }

  function looks(kind) {
    const [key, list] = LISTS[kind];
    ui.optionsTitle.textContent = t(`color${capital(kind)}`);
    ui.buyAsk.hidden = ui.optionsLine.hidden = true;
    const worn = garage.current[key];
    const names = Object.keys(data.garage[list]);
    const tiles = names.map((name) => {
      const change = { [key]: name };
      const price = shop && lookPrice(data.shops, kind, name, worn);
      return tile(t(`${key}${capital(name)}`), picture(photos.car(changed(change))), { worn: name === worn, price: tag(price), onShow: () => show(kind, change), onPick: () => keep(change, price) });
    });
    menu.fill(ui.optionStrip, tiles);
    return tiles[names.indexOf(worn)];
  }

  function stance() {
    for (const [name, { min, max, step }] of Object.entries(data.garage.stance)) {
      const slider = ui[`stance${capital(name)}`];
      Object.assign(slider, { min, max, step });
      slider.value = garage.current.stance[name];
    }
    show('stance');
    return ui.stanceHeight;
  }

  function plate() {
    ui.plateText.value = garage.current.plate;
    show('plate');
    return ui.plateText;
  }

  function swatches() {
    ui.swatchTitle.textContent = t(`color${capital(paint)}`);
    ui.swatchPrice.replaceChildren(tag(data.shops.looks[paint]));
    const worn = garage.current.colors[paint];
    const list = data.garage.colors[paint];
    const values = list.includes(worn) ? list : [worn, ...list];
    const buttons = values.map((value) => {
      const change = { colors: { [paint]: value } };
      const button = Object.assign(document.createElement('button'), { type: 'button', ariaLabel: value });
      if (value !== 'none') button.style.background = value;
      if (value === 'none') button.append(icon(noneIcon));
      if (value === worn) button.insertAdjacentHTML('beforeend', `<b class="worn">${checkIcon}</b>`);
      button.addEventListener('focus', () => show(paint, change));
      button.addEventListener('click', () => keep(change, shop && lookPrice(data.shops, paint, value, worn)));
      return button;
    });
    ui.swatches.replaceChildren(...buttons);
    ui.swatches.style.setProperty('--columns', Math.ceil(buttons.length / Math.ceil(buttons.length / SWATCHES_PER_ROW)));
    show(paint);
    return buttons[values.indexOf(worn)];
  }

  ui.driveCar.addEventListener('click', () => (shop ? shop.onLeave() : onDrive()));
  ui.agree.addEventListener('click', () => agreed());
  ui.keepMoney.addEventListener('click', () => {
    ui.buyAsk.hidden = true;
    menu.selectFirst();
  });
  ui.openParts.addEventListener('click', () => menu.open('parts', { enter: parts }));
  ui.openPaint.addEventListener('click', () => menu.open('paints', { enter: () => paints(PAINTS) }));
  ui.openLights.addEventListener('click', () => menu.open('paints', { enter: () => paints(LIGHTS) }));
  ui.openStance.addEventListener('click', () => menu.open('stance', { enter: stance }));
  ui.openPlate.addEventListener('click', () => menu.open('plate', { enter: plate }));
  for (const name of Object.keys(data.garage.stance)) {
    ui[`stance${capital(name)}`].addEventListener('input', ({ target }) => {
      garage.change({ ...garage.current, stance: { ...garage.current.stance, [name]: target.valueAsNumber } });
      show('stance');
    });
  }
  ui.plateText.addEventListener('input', () => {
    ui.plateText.value = cleanPlate(ui.plateText.value);
    garage.change({ ...garage.current, plate: ui.plateText.value });
    show('plate');
  });
  ui.plateText.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault(); // Or the button behind this screen is pressed as well.
    menu.back();
  });
  ui.carName.addEventListener('change', () => garage.rename(ui.carName.value));
  ui.carName.addEventListener('keydown', (event) => event.key === 'Enter' && menu.selectFirst());
  ui.copyCar.addEventListener('click', () => {
    garage.copy();
    oneCar();
    menu.selectFirst();
  });
  ui.deleteCar.addEventListener('click', () => askDelete(true));
  ui.keepCar.addEventListener('click', () => askDelete(false));
  ui.dropCar.addEventListener('click', () => {
    garage.remove();
    menu.back();
  });

  // Dragging beside the menus turns the camera around the car.
  let from;
  ui.menu.addEventListener('pointerdown', (event) => {
    if (ui.menu.dataset.garage === '' && !event.target.closest('button, input, .items, #swatches')) from = event.clientX;
  });
  addEventListener('pointermove', (event) => {
    if (from === undefined) return;
    camera.turn((from - event.clientX) * data.garage.camera.dragRate);
    from = event.clientX;
  });
  for (const name of ['pointerup', 'pointercancel']) addEventListener(name, () => (from = undefined));

  return {
    // `cars` is the garage to show. `picking` chooses a car for free driving
    // instead of changing it, and in a `shop` things cost money.
    open({ cars: shown, picking = false, shop: here }) {
      garage = shown;
      shop = here;
      showBalance();
      if (!garage.cars.length) garage.create();
      const says = shop ? t(`${shop.name}Hello${1 + Math.floor(Math.random() * data.shops.greetings)}`) : '';
      for (const line of [ui.garageLine, ui.optionsLine, ui.carLine]) line.textContent = says;
      const open = (name, enter) => menu.open(name, { root: true, closable: true, enter });
      if (shop?.name === 'gallery') open('options', vehicles);
      else if (shop && garage.cars.length < 2) open('car', oneCar);
      else open('garage', () => cars(picking));
    },
  };
}
