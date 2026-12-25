// Derya's flip chart. The pages are drawn here so that they can be translated.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { t } from '../i18n.js';
import { clamp } from '../game/math.js';

const PIXELS = 1200; // Page width.
const ROWS = 16;
const font = (size, weight = 400) => `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;

const drawings = [
  (c, w, h, { ink, accent }) => {
    c.fillStyle = accent;
    c.fillRect(0, h * 0.72, w, h * 0.28);
    c.fillStyle = ink;
    c.font = font(132, 700);
    c.fillText(t('pageTitle'), 90, h * 0.4, w - 180);
    c.font = font(66);
    c.fillText(t('pageSubtitle'), 94, h * 0.53, w - 180);
    c.fillStyle = '#ffffff';
    c.font = font(48);
    c.fillText(t('pageAuthor'), 94, h * 0.885, w - 180);
  },
  (c, w, h, { ink, slices }, chart) => {
    c.fillStyle = ink;
    c.font = font(82, 700);
    c.fillText(t('pageWeek'), 80, 130, w - 160);
    const total = chart.reduce((sum, value) => sum + value, 0);
    const [x, y, radius] = [w * 0.31, h * 0.58, h * 0.325];
    let from = -Math.PI / 2;
    chart.forEach((value, i) => {
      const to = from + (value / total) * Math.PI * 2;
      c.beginPath();
      c.moveTo(x, y);
      c.arc(x, y, radius, from, to);
      c.closePath();
      c.fillStyle = slices[i];
      c.fill();
      c.lineWidth = 7;
      c.strokeStyle = data.story.page.paper;
      c.stroke();
      from = to;
      const top = h * 0.41 + i * 135;
      c.fillStyle = slices[i];
      c.fillRect(w * 0.6, top - 40, 46, 46);
      c.fillStyle = ink;
      c.font = font(54);
      c.fillText(t(['sliceCar', 'sliceMusic', 'sliceDerya'][i]), w * 0.6 + 70, top, 190);
      c.font = font(60, 700);
      c.textAlign = 'right';
      c.fillText(t('percent', { value }), w - 70, top + 2);
      c.textAlign = 'left';
    });
  },
  (c, w, h, { ink, accent }) => {
    c.fillStyle = ink;
    c.font = font(98, 700);
    c.fillText(t('pageResult'), 80, 165, w - 160);
    c.fillStyle = accent;
    c.fillRect(82, 205, 220, 10);
    ['pageCar', 'pageMusic', 'pageDerya'].forEach((key, i) => {
      const y = h * 0.47 + i * 150;
      c.strokeStyle = accent;
      c.lineWidth = 7;
      c.strokeRect(90, y - 54, 62, 62);
      c.lineWidth = 13;
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(102, y - 26);
      c.lineTo(118, y - 8);
      c.lineTo(158, y - 64);
      c.stroke();
      c.fillStyle = ink;
      c.font = font(64);
      c.fillText(t(key), 200, y, w - 290);
    });
  },
];

export function createChart(anchor) {
  const { page } = data.story;
  const pages = drawings.map((draw, i) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: PIXELS, height: Math.round((PIXELS * page.height) / page.width) });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const geometry = new THREE.PlaneGeometry(page.width, page.height, 1, ROWS);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.95 }));
    // The back of a page is blank.
    const back = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: page.paper, roughness: 0.95, side: THREE.BackSide }));
    mesh.castShadow = mesh.receiveShadow = back.receiveShadow = true;
    mesh.frustumCulled = back.frustumCulled = false;
    mesh.add(back);
    anchor.add(mesh);
    return { mesh, draw, canvas, back, depth: (drawings.length - i) * 0.0035, turned: 0 };
  });
  const released = new THREE.Vector3(); // The last place the hand held a page.
  const cornerOf = ({ mesh }, into) => mesh.localToWorld(into.fromBufferAttribute(mesh.geometry.attributes.position, Math.round(ROWS * 0.86) * 2));

  function bend({ mesh, depth, turned }) {
    const { position } = mesh.geometry.attributes;
    const length = data.story.page.height / ROWS;
    // The free edge trails behind while the page swings over the top.
    let y = 0;
    let z = depth - THREE.MathUtils.smoothstep(turned, 0.25, 0.8) * (0.05 + depth * 2);
    for (let row = 0; row <= ROWS; row++) {
      const lag = 0.45 * (row / ROWS);
      const angle = THREE.MathUtils.smoothstep(clamp(turned * 1.45 - lag, 0, 1), 0, 1) * Math.PI * 2;
      if (row) {
        y -= Math.cos(angle) * length;
        z += Math.sin(angle) * length;
      }
      for (const side of [0, 1]) position.setXYZ(row * 2 + side, (side - 0.5) * data.story.page.width, y, z);
    }
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }

  return {
    // Draws the pages with the current shares, colours and language.
    draw(chart) {
      const { page } = data.story;
      for (const { mesh, draw, canvas, back } of pages) {
        const context = canvas.getContext('2d');
        context.fillStyle = page.paper;
        context.fillRect(0, 0, canvas.width, canvas.height);
        draw(context, canvas.width, canvas.height, page, chart);
        mesh.material.map.needsUpdate = true;
        back.material.color.set(page.paper);
      }
    },
    // Shows a page at once, or turns to it during updates.
    show(index, dt = Infinity) {
      pages.forEach((page, i) => {
        const target = i < index ? 1 : 0;
        const step = dt / data.story.page.turnSeconds;
        page.turned = clamp(target, page.turned - step, page.turned + step);
        bend(page);
      });
    },
    // Where the hand that turns the pages is: on the lower corner until it lets
    // go, then on its way down to the next page.
    grip(into) {
      const { releasedAt } = data.story.page;
      const turning = pages.find(({ turned }) => turned > 0 && turned < 1);
      const next = pages.find(({ turned }) => turned === 0) ?? pages.at(-1);
      if (!turning) return cornerOf(next, into);
      if (turning.turned < releasedAt) return released.copy(cornerOf(turning, into));
      return cornerOf(next, into).lerp(released, 1 - THREE.MathUtils.smoothstep(turning.turned, releasedAt, 1));
    },
  };
}
