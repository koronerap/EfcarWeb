// Revs and speed behind the steering wheel, as interiors.json says for each
// vehicle: round dials whose needles and rings are part of the model, or one
// screen. The faces are drawn for the vehicle being driven.
import * as THREE from 'three';
import { engineRpm } from '../audio/engine-speed.js';
import { data } from '../data/index.js';
import { dialAngle, gearName, onDial, revScale } from '../dial.js';
import { clamp, ease, radians } from '../game/math.js';
import { vehicle } from '../game/vehicles.js';

export const CLUSTERS = ['modern', 'segments']; // Digital screens, for cockpits without needles.

const SIZE = 512; // Pixels across a dial.
const FONT = '"Segoe UI", system-ui, sans-serif';
// Which bars of a seven part digit are lit: top, upper right, lower right, bottom, lower left, upper left, middle.
const BARS = { 0: '1111110', 1: '0110000', 2: '1101101', 3: '1111001', 4: '0110011', 5: '1011011', 6: '1011111', 7: '1110000', 8: '1111111', 9: '1111011', N: '0010101', R: '0000101' };

// Lit from behind, so the light of the street does not matter.
function createCanvas(width, height) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { context: canvas.getContext('2d'), texture, material: new THREE.MeshBasicMaterial({ map: texture }) };
}

function createFace(cockpit, name) {
  const seat = cockpit.getObjectByName(`dial${name}`);
  const needle = cockpit.getObjectByName(`needle${name}`);
  const { context, texture, material } = createCanvas(SIZE, SIZE);
  const face = new THREE.Mesh(new THREE.CircleGeometry(1, 48), material);
  face.position.z = 0.012; // The size of the dial is 1.
  seat.add(face);
  const hand = new THREE.MeshBasicMaterial();
  needle.traverse((object) => {
    if (object.isMesh && object.material.name === 'stitch') object.material = hand;
  });
  return {
    textures: [texture],
    turn: (degrees) => (needle.rotation.z = -radians(degrees)),
    // `red` is where the red part begins, on a scale that ends at `max`.
    draw(look, { max, step, small, red, title }) {
      const { dials } = data.cockpit;
      const at = (value) => dialAngle(dials, value, max);
      const mark = (value, from, to) => {
        context.beginPath();
        context.moveTo(...onDial(at(value), from));
        context.lineTo(...onDial(at(value), to));
        context.stroke();
      };
      material.color.setScalar(dials.brightness);
      hand.color.set(look.needle);
      context.setTransform(SIZE / 100, 0, 0, SIZE / 100, SIZE / 2, SIZE / 2);
      context.fillStyle = look.face;
      context.fillRect(-50, -50, 100, 100);
      if (red) {
        context.strokeStyle = look.red;
        context.lineWidth = 5;
        context.beginPath();
        context.arc(0, 0, 44, radians(at(red) - 90), radians(dials.to - 90));
        context.stroke();
      }
      context.strokeStyle = context.fillStyle = look.marks;
      context.lineWidth = 0.9;
      for (let value = 0; value <= max + 0.001; value += small) mark(value, 43, 47);
      context.lineWidth = 2;
      context.font = `600 11px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      for (let value = 0; value <= max + 0.001; value += step) {
        mark(value, 39.5, 47);
        context.fillText(value, ...onDial(at(value), 30.5));
      }
      context.font = `500 7px ${FONT}`;
      context.fillText(title, 0, 21);
      texture.needsUpdate = true;
    },
  };
}

function createScreen(cockpit) {
  const seat = cockpit.getObjectByName('screenDials');
  const { width, height } = seat.userData;
  const wide = Math.round((SIZE * width) / height / 1.6);
  const tall = Math.round(SIZE / 1.6);
  const { context, texture, material } = createCanvas(wide, tall);
  seat.add(new THREE.Mesh(new THREE.PlaneGeometry(width, height), material));
  let shown;

  function segments(text, x, y, size, look) {
    const w = size * 0.52;
    const t = size * 0.13;
    const half = size / 2;
    const bars = [[t * 0.6, 0, w - t * 1.2, t], [w - t, t * 0.6, t, half - t * 0.9], [w - t, half + t * 0.3, t, half - t * 0.9], [t * 0.6, size - t, w - t * 1.2, t], [0, half + t * 0.3, t, half - t * 0.9], [0, t * 0.6, t, half - t * 0.9], [t * 0.6, half - t / 2, w - t * 1.2, t]];
    [...text].forEach((letter, i) => {
      bars.forEach(([bx, by, bw, bh], k) => {
        // Bars that are off can still be made out.
        context.globalAlpha = BARS[letter]?.[k] === '1' ? 1 : 0.09;
        context.fillStyle = look.marks;
        context.fillRect(x + i * (w + t * 1.5) + bx, y + by, bw, bh);
      });
    });
    context.globalAlpha = 1;
  }

  return {
    textures: [texture],
    // `revs` and `red` are shares of the scale.
    draw(look, { revs, red, speed, gear }) {
      const steps = 28;
      const lit = Math.round(clamp(revs, 0, 1) * steps);
      const state = `${lit} ${speed} ${gear} ${look.marks} ${look.face} ${look.cluster}`;
      if (state === shown) return;
      shown = state;
      material.color.setScalar(data.cockpit.dials.brightness);
      context.setTransform(tall / 100, 0, 0, tall / 100, 0, 0);
      const right = (100 * wide) / tall;
      context.fillStyle = look.face;
      context.fillRect(0, 0, right, 100);
      const digits = String(speed).padStart(3, ' ');
      const old = look.cluster === 'segments';
      // The bars grow with the revs on the old screen and stay low on the new one.
      for (let i = 0; i < steps; i++) {
        const share = i / (steps - 1);
        const barHeight = old ? 12 + 26 * share ** 1.6 : 11;
        context.globalAlpha = i < lit ? 1 : 0.13;
        context.fillStyle = share >= red ? look.red : look.marks;
        context.fillRect(8 + share * (right - 20), (old ? 42 : 20) - barHeight, ((right - 20) / steps) * 0.66, barHeight);
      }
      context.globalAlpha = 1;
      if (old) {
        segments(digits, right * 0.24, 52, 40, look);
        segments(gear, 12, 60, 28, look);
        context.fillStyle = look.marks;
        context.font = `600 11px ${FONT}`;
        context.textAlign = 'left';
        context.textBaseline = 'alphabetic';
        context.fillText('km/h', right * 0.24 + 86, 92);
        return (texture.needsUpdate = true);
      }
      context.textBaseline = 'alphabetic';
      context.textAlign = 'center';
      context.fillStyle = look.needle;
      context.font = `700 62px ${FONT}`;
      context.fillText(gear, right * 0.5, 86);
      context.fillStyle = look.marks;
      context.font = `600 38px ${FONT}`;
      context.textAlign = 'right';
      context.fillText(speed, right - 14, 74);
      context.font = `500 11px ${FONT}`;
      context.fillText('km/h', right - 14, 90);
      context.textAlign = 'left';
      context.font = `600 24px ${FONT}`;
      context.fillText((revs * revScale(vehicle.engine.redlineRpm)).toFixed(1), 12, 74);
      context.font = `500 11px ${FONT}`;
      context.fillText('x1000', 12, 90);
      texture.needsUpdate = true;
    },
  };
}

export function createDials(cockpit, name) {
  const digital = Boolean(cockpit.getObjectByName('screenDials'));
  const revs = digital ? undefined : createFace(cockpit, 'Revs');
  const speed = digital ? undefined : createFace(cockpit, 'Speed');
  const screen = digital ? createScreen(cockpit) : undefined;
  let drawnFor;
  let scale;
  const shown = { revs: 0, speed: 0 };

  function draw(look) {
    const { redFrom, speedStep } = data.cockpit.dials;
    const { engine, driving } = vehicle;
    // Every second number on a crowded scale.
    const most = Math.ceil((driving.nitro.maxSpeed * 3.6) / speedStep / 2) * speedStep * 2;
    scale = { revs: revScale(engine.redlineRpm), speed: most };
    if (digital) return;
    revs.draw(look, { max: scale.revs, step: 1, small: 0.5, red: (engine.redlineRpm / 1000) * redFrom, title: 'x1000' });
    speed.draw(look, { max: most, step: speedStep * 2, small: speedStep / 2, title: 'km/h' });
  }

  return {
    redraw: () => (drawnFor = undefined),
    textures: [revs, speed, screen].flatMap((part) => part?.textures ?? []),
    update(car, throttle, dt) {
      const { engine, driving } = vehicle;
      const look = data.interiors[name].dials;
      const state = `${engine.redlineRpm} ${driving.nitro.maxSpeed}`;
      if (state !== drawnFor) draw(look);
      drawnFor = state;
      const { dials } = data.cockpit;
      shown.revs = ease(shown.revs, engineRpm(car, throttle, driving.engine, engine) / 1000, dials.needleRate, dt);
      shown.speed = ease(shown.speed, Math.abs(car.speed) * 3.6, dials.needleRate, dt);
      if (digital) {
        const red = ((engine.redlineRpm / 1000) * dials.redFrom) / scale.revs;
        screen.draw(look, { revs: shown.revs / scale.revs, red, speed: Math.round(shown.speed), gear: gearName(car) });
        return;
      }
      revs.turn(dialAngle(dials, shown.revs, scale.revs));
      speed.turn(dialAngle(dials, shown.speed, scale.speed));
    },
  };
}
