// The nitro left in the tank, as an arc around the edge of the speedometer.
import nitroIcon from 'lucide-static/icons/zap.svg?raw';
import { data, onDataChange } from './data/index.js';
import { dialArc, onDial } from './dial.js';

const RADIUS = 50; // The speedometer is 100 units across.
const ICON_BOX = 24; // As drawn in the icon package.

export function createNitroGauge(ui) {
  let shown;

  function draw() {
    const { from, to, gap, width, border, iconSize, iconAngle, color } = data.hud.nitro;
    const middle = RADIUS + gap + width / 2;
    const edge = middle + width / 2 + border;
    const arc = dialArc(from, to, middle);
    ui.nitroGauge.setAttribute('viewBox', `${-edge} ${-edge} ${edge * 2} ${edge * 2}`);
    ui.nitroGauge.style.inset = `${RADIUS - edge}%`;
    ui.nitroGauge.style.color = color;
    ui.nitroTank.setAttribute('d', arc);
    ui.nitroTank.setAttribute('stroke-width', width + border * 2);
    ui.nitroLeft.setAttribute('d', arc);
    ui.nitroLeft.setAttribute('stroke-width', width);
    // The icon stands just before the empty end.
    const [x, y] = onDial(from - Math.sign(to - from) * iconAngle, middle);
    ui.nitroIcon.setAttribute('transform', `translate(${x - iconSize / 2} ${y - iconSize / 2}) scale(${iconSize / ICON_BOX})`);
  }
  ui.nitroIcon.innerHTML = nitroIcon;
  draw();
  onDataChange('hud', draw);

  return {
    update({ nitro, boosting }) {
      const state = `${nitro.toFixed(3)} ${boosting}`;
      if (state === shown) return;
      shown = state;
      ui.nitroLeft.setAttribute('stroke-dashoffset', 1 - nitro);
      ui.nitroGauge.classList.toggle('burning', boosting);
    },
  };
}
