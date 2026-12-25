// Menu screens and moving through them with arrow keys or a controller.
import { data } from './data/index.js';
import { createStrip } from './menu-strip.js';

const FOCUSABLE = 'button, a[href], input:not([type="file"]), select';
const SLIDER_STEPS = 5; // Slider steps for one press on the controller.

export function createMenu(ui, { onRootBack }) {
  const screens = Object.fromEntries([...ui.menu.querySelectorAll('[data-screen]')].map((element) => [element.dataset.screen, element]));
  const strips = new Map([...ui.menu.querySelectorAll('.items')].map((nav) => [nav, createStrip(nav)]));
  const stripOf = (element) => strips.get(element?.closest('.items'));
  let last; // Selected before the focus went elsewhere.
  let resting = true; // The stick was let go since the screen opened.
  const pressed = new Set(); // Keys pressed since then. One that is still held from the drive moves nothing.
  let stack = []; // Names of the open screens and what was selected in them.

  const usable = () => [...ui.menu.querySelectorAll(FOCUSABLE)].filter((element) => !element.disabled && element.checkVisibility());
  const selected = () => usable().find((element) => element === document.activeElement);

  function select(element) {
    const strip = stripOf(element);
    if (strip) strip.select(element);
    else element.focus({ preventScroll: true });
  }

  function selectFirst() {
    const items = usable().filter((element) => element !== ui.back);
    select(items.find((element) => element.classList.contains('primary')) ?? items.find(stripOf) ?? items[0] ?? ui.back);
  }

  function show() {
    const { name, closable, enter } = stack.at(-1);
    for (const [key, element] of Object.entries(screens)) element.hidden = key !== name;
    ui.menu.dataset.open = name;
    ui.menu.hidden = false;
    ui.back.hidden = stack.length < 2 && !closable;
    ui.menu.scrollTop = 0;
    resting = false;
    pressed.clear();
    const focus = enter?.() ?? stack.at(-1).focus;
    if (focus?.isConnected && focus.checkVisibility()) select(focus);
    else selectFirst();
  }

  // Picks the closest control in a direction, preferring those in line.
  function move(x, y) {
    const from = selected();
    if (!from) return last?.isConnected && last.checkVisibility() ? select(last) : selectFirst();
    const strip = stripOf(from);
    if (strip && x) return strip.step(x);
    const a = from.getBoundingClientRect();
    let best;
    for (const element of usable()) {
      if (element === from || (strip && stripOf(element) === strip)) continue;
      const b = element.getBoundingClientRect();
      const along = x ? (x > 0 ? b.left - a.right : a.left - b.right) : y > 0 ? b.top - a.bottom : a.top - b.bottom;
      if (along < -4) continue;
      const across = x ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
      const offset = x ? Math.abs(b.top - a.top) : Math.abs(b.left - a.left);
      const cost = along + across * 4 + offset * 0.01;
      if (!best || cost < best.cost) best = { element, cost };
    }
    if (!best) return;
    select(stripOf(best.element)?.current ?? best.element);
    if (!stripOf(best.element)) best.element.scrollIntoView({ block: 'nearest' });
  }

  function slide(slider, direction) {
    slider.stepUp(direction * SLIDER_STEPS);
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const menu = {
    // `root` closes everything else first and `closable` still offers the way back.
    // `enter` runs whenever the screen appears and may return what to select.
    // `replace` puts it in the place of the open screen.
    open(name, { root = false, closable = false, replace = false, enter } = {}) {
      if (root) stack = [];
      else if (replace) stack.pop();
      else if (stack.length) stack.at(-1).focus = document.activeElement;
      stack.push({ name, closable, enter });
      show();
    },
    close() {
      stack = [];
      ui.menu.hidden = true;
      document.activeElement?.blur();
    },
    back() {
      if (stack.length < 2) return onRootBack(stack[0]?.name);
      stack.pop();
      show();
    },
    select,
    selectFirst,
    fill: (nav, buttons) => strips.get(nav).fill(buttons),
    // One frame of controller input.
    steer({ x, y, accept, back, held }) {
      if (ui.menu.hidden) return;
      const now = selected();
      resting ||= !held;
      if (!resting) x = y = 0;
      if (x && now?.type === 'range') slide(now, x);
      else if (x || y) move(x, y);
      if (accept) (now ?? (selectFirst(), document.activeElement)).click();
      if (back) menu.back();
    },
  };

  ui.back.addEventListener('click', menu.back);
  addEventListener('keydown', (event) => {
    if (ui.menu.hidden || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('[data-dev-panel]')) return;
    if (!event.repeat) pressed.add(event.key);
    else if (!pressed.has(event.key)) return event.preventDefault();
    const direction = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    if (!direction || (direction[0] && ['range', 'text'].includes(event.target.type))) return;
    event.preventDefault();
    move(...direction);
  });
  ui.menu.addEventListener('focusin', (event) => (last = event.target));
  // The mouse and the keys share one selection. A strip would slide away from
  // under the mouse, so it waits for a click.
  ui.menu.addEventListener('pointermove', (event) => {
    const target = event.target.closest('button, a[href]');
    if (target && !stripOf(target)) target.focus({ preventScroll: true });
  });
  return menu;
}

// Turns held controller buttons into single steps that repeat after a while.
export function createPadSteps() {
  const last = {};
  let repeatIn = 0;
  return (pad, dt) => {
    const { gamepad, menuPad } = data.controls;
    const down = (index) => (pad?.buttons[index]?.value ?? 0) > 0.5;
    const stick = (axis) => (Math.abs(pad?.axes[axis] ?? 0) > menuPad.stickAt ? Math.sign(pad.axes[axis]) : 0);
    const x = down(menuPad.right) - down(menuPad.left) || stick(0);
    const y = x ? 0 : down(menuPad.down) - down(menuPad.up) || stick(1);
    const changed = x !== (last.x ?? 0) || y !== (last.y ?? 0);
    repeatIn = changed ? menuPad.repeatAfter : repeatIn - dt;
    const step = (x || y) && (changed || repeatIn <= 0);
    if (step && !changed) repeatIn = menuPad.repeatEvery;
    const now = { x, y, accept: down(gamepad.accept), back: down(gamepad.back) };
    const result = { x: step ? x : 0, y: step ? y : 0, accept: now.accept && !last.accept, back: now.back && !last.back, held: Boolean(x || y) };
    Object.assign(last, now);
    return result;
  };
}
