// The map of the whole town. Every place is a button, so the menu's own controls
// move between them. Choosing one shows the way to it.
import starIcon from 'lucide-static/icons/star.svg?raw';
import { data } from './data/index.js';
import { drawStars, eventTitle, formatGoal, shopTitle } from './event-card.js';
import { t } from './i18n.js';
import { signIcons } from './sign-icons.js';

const element = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};
const capital = (name) => name[0].toUpperCase() + name.slice(1);

export function createBigMap(ui, { menu, onPick }) {
  const canvas = ui.townMap;
  const context = canvas.getContext('2d');
  let shown; // What the open map shows.
  let view;

  // North is up. Left is +x in the world, as on the small map.
  function measure() {
    const all = shown.town.edge.flat();
    const { margin } = data.minimap.town;
    const [xs, zs] = [0, 1].map((n) => all.map((point) => point[n]));
    const [x0, x1, z0, z1] = [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...zs) - margin, Math.max(...zs) + margin];
    const { clientWidth: width, clientHeight: height } = canvas;
    const scale = Math.min(width / (x1 - x0), height / (z1 - z0));
    view = { width, height, scale, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  }
  const place = ({ x, z }) => [view.width / 2 - (x - view.x) * view.scale, view.height / 2 - (z - view.z) * view.scale];

  function draw() {
    measure();
    const { town, car, way } = shown;
    const { minimap } = data;
    const pixels = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(view.width * pixels);
    canvas.height = Math.round(view.height * pixels);
    context.setTransform(pixels, 0, 0, pixels, 0, 0);
    const line = (points, closed) => {
      context.beginPath();
      points.forEach(([x, z]) => context.lineTo(...place({ x, z })));
      if (closed) context.closePath();
    };
    // The sea begins at the shore and goes on below the picture and beside it.
    line(town.shore);
    const [[, right], [, left]] = [town.shore[0], town.shore.at(-1)].map(([x, z]) => place({ x, z }));
    for (const corner of [[0, left], [0, view.height], [view.width, view.height], [view.width, right]]) context.lineTo(...corner);
    context.closePath();
    context.fillStyle = minimap.town.sea;
    context.fill();
    context.beginPath();
    for (const loop of town.edge) {
      loop.forEach(([x, z], i) => context[i ? 'lineTo' : 'moveTo'](...place({ x, z })));
      context.closePath();
    }
    context.fillStyle = minimap.road;
    context.fill('evenodd');
    const { names, nameMetres, smallestName } = minimap.town;
    context.font = `600 ${Math.max(smallestName, nameMetres * view.scale)}px ${getComputedStyle(canvas).fontFamily}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = names;
    for (const [name, at] of Object.entries(data.map.regions)) {
      const [x, z] = at.split(' ').map(Number);
      context.fillText(t(`region${capital(name)}`), ...place({ x, z }));
    }
    for (const start of shown.starts) {
      if (start.type !== 'search') continue;
      context.beginPath();
      context.arc(...place(start), start.radius * view.scale, 0, Math.PI * 2);
      context.fillStyle = context.strokeStyle = start.color;
      context.globalAlpha = minimap.searchFill;
      context.fill();
      context.globalAlpha = 1;
      context.lineWidth = minimap.searchLine;
      context.stroke();
    }
    if (way) {
      line(way.points);
      context.lineWidth = minimap.guideWidth;
      context.lineJoin = context.lineCap = 'round';
      context.strokeStyle = way.color;
      context.stroke();
    }
    const [x, y] = place(car);
    context.translate(x, y);
    context.rotate(-car.heading);
    context.beginPath();
    for (const [right, down] of [[0, -11], [8, 8], [0, 4], [-8, 8]]) context.lineTo(right, down);
    context.closePath();
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.strokeStyle = 'rgb(10 13 19 / 0.9)';
    context.stroke();
    context.fillStyle = minimap.car;
    context.fill();
  }

  const ofStory = (type) => type === 'goal' || type === 'search';
  const titleOf = ({ name, type, shop }) => (ofStory(type) ? t(`${type}${capital(name)}`) : shop ? shopTitle(name) : eventTitle(name));

  function describe({ name, type, shop, color }) {
    const result = shown.save?.events[name];
    ui.placeCard.style.setProperty('--event', color);
    ui.placeName.replaceChildren(element('i', { innerHTML: signIcons[type] }), titleOf({ name, type, shop }));
    ui.placeTask.textContent = ofStory(type) ? t(`${type}${capital(name)}Line`) : shop ? t(`shop${capital(name)}Line`) : t(`task${capital(type)}`);
    const goals = shop || ofStory(type) ? [] : data.events.list[name].goals;
    ui.placeStars.hidden = !goals.length;
    drawStars(ui.placeStars, result?.reached ?? 0, goals.length);
    ui.placeBest.textContent = result ? `${t('bestScore')}: ${formatGoal(type, result.best)}` : '';
  }

  function fill() {
    draw();
    ui.pins.replaceChildren(...shown.starts.map((start) => {
      const pin = element('button', { type: 'button', innerHTML: signIcons[start.type], ariaLabel: titleOf(start) });
      const [x, y] = place(start);
      Object.assign(pin.style, { left: `${x}px`, top: `${y}px`, background: start.color });
      const reached = shown.save?.events[start.name]?.reached ?? 0;
      if (reached) pin.append(element('span', { className: 'stars' }, ...Array.from({ length: reached }, () => element('i', { innerHTML: starIcon, className: 'won' }))));
      if (start.name === shown.chosen) pin.classList.add('chosen');
      pin.addEventListener('focus', () => describe(start));
      pin.addEventListener('click', () => onPick(start.name === shown.chosen ? undefined : start.name));
      return pin;
    }));
  }

  addEventListener('resize', () => shown && !ui.menu.hidden && ui.menu.dataset.open === 'map' && fill());

  return {
    // `chosen` is the name of the place the car is led to, `way` the line to it.
    open(what, options) {
      shown = what;
      menu.open('map', {
        ...options,
        enter() {
          fill();
          const { starts, car, chosen } = shown;
          const best = (start) => (start.name === chosen ? -1 : Math.hypot(start.x - car.x, start.z - car.z));
          const index = starts.reduce((found, start, i) => (best(start) < best(starts[found]) ? i : found), 0);
          return ui.pins.children[index];
        },
      });
    },
  };
}
