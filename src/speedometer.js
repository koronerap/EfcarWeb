// Revs, gear and speed in the corner of the screen.
import { engineRpm } from './audio/engine-speed.js';
import { data, onDataChange } from './data/index.js';
import { dialAngle, dialArc, gearName, onDial, revScale, shownSpeed } from './dial.js';
import { ease } from './game/math.js';
import { vehicle } from './game/vehicles.js';

const node = (tag, attributes, text = '') => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.textContent = text;
  return element;
};

export function createSpeedometer(ui) {
  let scale; // What the face was drawn for.
  let revs = 0;
  const setText = (element, text) => element.textContent !== text && (element.textContent = text);

  function drawFace() {
    const { from, to, radius, tick, halfTick, numbersIn, numberSize, needleFrom, redFrom, needle, red } = data.hud.speedometer;
    const { redlineRpm } = vehicle.engine;
    const max = (scale = revScale(redlineRpm));
    const at = (thousands) => dialAngle({ from, to }, thousands, max);
    const parts = [node('path', { d: dialArc(at((redlineRpm / 1000) * redFrom), to, radius - tick / 2), stroke: red, 'stroke-width': tick, opacity: 0.55 })];
    for (let half = 0; half <= max * 2; half++) {
      const long = half % 2 ? halfTick : tick;
      const [x1, y1] = onDial(at(half / 2), radius);
      const [x2, y2] = onDial(at(half / 2), radius - long);
      parts.push(node('line', { x1, y1, x2, y2, 'stroke-width': half % 2 ? 0.7 : 1.3 }));
      if (half % 2) continue;
      const [x, y] = onDial(at(half / 2), radius - numbersIn);
      parts.push(node('text', { x, y, 'font-size': numberSize }, half / 2));
    }
    ui.revFace.replaceChildren(...parts);
    ui.revNeedle.setAttribute('d', `M-1.3 ${-needleFrom} L-0.5 ${-radius} L0.5 ${-radius} L1.3 ${-needleFrom}Z`);
    ui.revNeedle.setAttribute('fill', needle);
  }
  onDataChange('hud', () => (scale = undefined));

  return {
    update(car, throttle, dt) {
      const { engine, driving } = vehicle;
      if (scale !== revScale(engine.redlineRpm)) drawFace();
      revs = ease(revs, engineRpm(car, car.boosting ? 1 : throttle, driving.engine, engine) / 1000, data.hud.speedometer.needleRate, dt);
      ui.revNeedle.setAttribute('transform', `rotate(${dialAngle(data.hud.speedometer, revs, scale).toFixed(1)})`);
      setText(ui.gear, gearName(car));
      setText(ui.speed, String(shownSpeed(car)));
    },
  };
}
