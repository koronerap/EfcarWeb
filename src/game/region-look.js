// The light of the region the camera is in: sky, haze and the colours of the film. On the
// way from one region to the next they mix.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { lightFor, tintOf } from '../picture/tone.js';

const CUT = 30; // Metres. A camera that jumps further is somewhere else at once.
const SKY = ['zenith', 'horizon'];

const linear = (color) => new THREE.Color(color).toArray();

export function createRegionLook() {
  const looks = {};
  const colors = { zenith: new THREE.Color(), horizon: new THREE.Color() };
  const look = { shadows: [1, 1, 1], lights: [1, 1, 1], saturation: 1 };
  const before = new THREE.Vector3(Infinity, 0, 0);
  let now = {}; // The share of every region.
  let plain;

  return {
    look,
    // `sky` has the colours outside of the town, as light.
    apply(sky) {
      plain = sky;
      const { exposure } = data.world.light;
      for (const [name, { shadows, lights, ...region }] of Object.entries(data.regions.looks)) {
        looks[name] = { shadows: tintOf(linear(shadows)), lights: tintOf(linear(lights)), saturation: region.saturation };
        for (const part of SKY) looks[name][part] = new THREE.Color().fromArray(lightFor(linear(region[part]), exposure));
      }
    },
    // `regionsAt` gives the shares of a place, and without it there are no regions.
    update(regionsAt, { x, y, z }, dt) {
      const jumped = Math.hypot(before.x - x, before.z - z) > CUT || !Object.keys(now).length;
      before.set(x, y, z);
      if (!regionsAt) {
        now = {};
        for (const part of SKY) colors[part].copy(plain[part]);
        Object.assign(look, { shadows: [1, 1, 1], lights: [1, 1, 1], saturation: 1 });
        return { colors, look };
      }
      const shares = regionsAt(x, z, data.regions.blend);
      const step = jumped ? 1 : 1 - Math.exp(-dt / Math.max(data.regions.seconds, 0.001));
      for (const part of SKY) colors[part].setRGB(0, 0, 0);
      Object.assign(look, { shadows: [0, 0, 0], lights: [0, 0, 0], saturation: 0 });
      for (const [name, share] of Object.entries(shares)) {
        now[name] = (now[name] ?? 0) + (share - (now[name] ?? 0)) * step;
        const region = looks[name];
        for (const part of SKY) {
          for (const channel of ['r', 'g', 'b']) colors[part][channel] += region[part][channel] * now[name];
        }
        for (const part of ['shadows', 'lights']) look[part] = look[part].map((value, i) => value + region[part][i] * now[name]);
        look.saturation += region.saturation * now[name];
      }
      return { colors, look };
    },
  };
}
