// The row of icons at the bottom of a menu. The chosen one stands in the middle
// and the others slide past it, around in a circle. Both sides always show the
// same number of icons: whoever changes sides fades out at one end and in at the other.
import carIcon from 'lucide-static/icons/car-front.svg?raw';
import paintIcon from 'lucide-static/icons/paint-bucket.svg?raw';
import lightsIcon from 'lucide-static/icons/lightbulb.svg?raw';
import stanceIcon from 'lucide-static/icons/sliders-horizontal.svg?raw';
import plateIcon from 'lucide-static/icons/rectangle-ellipsis.svg?raw';
import displayIcon from 'lucide-static/icons/monitor.svg?raw';
import controlsIcon from 'lucide-static/icons/gamepad-2.svg?raw';
import soundIcon from 'lucide-static/icons/volume-2.svg?raw';
import garageIcon from 'lucide-static/icons/warehouse.svg?raw';
import partsIcon from 'lucide-static/icons/wrench.svg?raw';
import previousIcon from 'lucide-static/icons/chevron-left.svg?raw';
import nextIcon from 'lucide-static/icons/chevron-right.svg?raw';
import flagIcon from 'lucide-static/icons/flag.svg?raw';
import houseIcon from 'lucide-static/icons/house.svg?raw';
import musicIcon from 'lucide-static/icons/music.svg?raw';
import playIcon from 'lucide-static/icons/play.svg?raw';
import restartIcon from 'lucide-static/icons/rotate-ccw.svg?raw';
import saveIcon from 'lucide-static/icons/save.svg?raw';
import settingsIcon from 'lucide-static/icons/settings.svg?raw';
import mapIcon from 'lucide-static/icons/map.svg?raw';
import leaveIcon from 'lucide-static/icons/log-out.svg?raw';
import skipIcon from 'lucide-static/icons/skip-forward.svg?raw';

const icons = { lights: lightsIcon, stance: stanceIcon, plate: plateIcon, sound: soundIcon, display: displayIcon, controls: controlsIcon, car: carIcon, paint: paintIcon, garage: garageIcon, parts: partsIcon, flag: flagIcon, house: houseIcon, music: musicIcon, play: playIcon, restart: restartIcon, save: saveIcon, settings: settingsIcon, skip: skipIcon, leave: leaveIcon, map: mapIcon };
const SWIPE = 40; // Pixels a finger moves for one step.
const SLIDE_SECONDS = 0.075; // Time in which about two thirds of the way is covered.
const LONGEST_FRAME = 0.018; // Seconds. A late frame slows the slide down instead of making it jump.
const WHEEL_PAUSE = 160; // Milliseconds between two steps of the mouse wheel.

export function createStrip(nav) {
  let buttons = [...nav.querySelectorAll('button')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let current;
  let count = 0;
  let position = 0; // The place in the circle that stands in the middle. Grows without end.
  let target = 0;
  let frame = 0;
  let before;

  for (const button of buttons) {
    const icon = Object.assign(document.createElement('i'), { innerHTML: icons[button.dataset.icon] });
    button.prepend(icon);
  }
  const shown = () => buttons.filter((button) => !button.hidden);

  function place() {
    const items = shown();
    const half = items.length / 2;
    const pair = items.length === 2; // Two icons cannot be even around one, so they stand still side by side.
    const fade = half - Math.floor((items.length - 1) / 2); // From the last full place to the end.
    items.forEach((item, i) => {
      const turns = i - position;
      const offset = pair ? i - 0.5 : turns - items.length * Math.round(turns / items.length);
      const distance = Math.abs(pair ? turns : offset);
      const seen = pair || items.length === 1 ? 1 : Math.min(1, Math.max(0, (half - distance) / fade));
      item.style.setProperty('--offset', offset.toFixed(4));
      item.style.setProperty('--near', Math.max(0, 1 - distance).toFixed(4));
      item.style.opacity = (seen * (1 - distance * 0.14)).toFixed(3);
      item.style.pointerEvents = seen > 0.5 ? '' : 'none';
    });
  }

  function slide(now) {
    const dt = Math.min(LONGEST_FRAME, Math.max(0, (now - (before ?? now)) / 1000));
    before = now;
    position += (target - position) * (1 - Math.exp(-dt / SLIDE_SECONDS));
    const done = Math.abs(target - position) < 0.002;
    if (done) position = target;
    place();
    frame = done ? 0 : requestAnimationFrame(slide);
    if (done) before = undefined;
  }

  function choose(button) {
    const items = shown();
    const index = items.indexOf(button);
    const changed = items.length !== count;
    current = button;
    count = items.length;
    for (const item of buttons) item.classList.toggle('current', item === button);
    nav.classList.toggle('still', count < 3);
    // The short way around the circle.
    target = count < 3 ? index : target + (index - target) - count * Math.round((index - target) / count);
    if (changed || calm.matches) {
      position = target;
      place();
    } else if (!frame) frame = requestAnimationFrame(slide);
    button.dispatchEvent(new Event('choose'));
  }

  // A page without the focus reports no focus events, so the place is set directly.
  function select(button) {
    choose(button);
    button.focus({ preventScroll: true });
  }

  function step(direction) {
    const items = shown();
    select(items[(items.indexOf(current) + direction + items.length) % items.length]);
  }

  nav.addEventListener('focusin', (event) => buttons.includes(event.target) && choose(event.target));

  for (const [className, icon, direction] of [['previous', previousIcon, -1], ['next', nextIcon, 1]]) {
    // Only for the mouse and touch. Keys move without it.
    const arrow = Object.assign(document.createElement('span'), { className: `arrow ${className}`, innerHTML: icon });
    arrow.addEventListener('click', () => step(direction));
    nav.append(arrow);
  }

  let wheelAt = 0;
  nav.addEventListener('wheel', (event) => {
    event.preventDefault();
    const amount = event.deltaY || event.deltaX;
    if (!amount || event.timeStamp - wheelAt < WHEEL_PAUSE) return;
    wheelAt = event.timeStamp;
    step(Math.sign(amount));
  }, { passive: false });

  let from;
  let swiped = false;
  nav.addEventListener('pointerdown', (event) => {
    from = event.clientX;
    swiped = false;
  });
  addEventListener('pointerup', () => (from = undefined));
  addEventListener('pointercancel', () => (from = undefined));
  nav.addEventListener('pointermove', (event) => {
    if (from === undefined || Math.abs(event.clientX - from) < SWIPE) return;
    step(event.clientX < from ? 1 : -1);
    from = event.clientX;
    swiped = true;
  });
  // The end of a swipe is not a click.
  nav.addEventListener('click', (event) => {
    if (swiped) event.stopPropagation();
    swiped = false;
  }, true);

  return {
    step,
    select,
    get current() {
      return current;
    },
    // Replaces the icons. The next one selected stands in the middle at once.
    fill(items) {
      for (const button of buttons) button.remove();
      buttons = items;
      nav.prepend(...items);
      count = 0;
      current = undefined;
    },
  };
}
