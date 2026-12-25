// Round map of the town that turns with the car, so up is always straight ahead.
import { data } from './data/index.js';
import { signIcons } from './sign-icons.js';

const ICON = 16; // Pixels across.
const RIM = 12; // Pixels kept free between an icon and the edge of the map.

function drawable(svg, color) {
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(svg.replaceAll('currentColor', color).replace(/stroke-width="[^"]*"/, 'stroke-width="2.6"'))}`;
  return image;
}

export function createMinimap(canvas) {
  const context = canvas.getContext('2d');
  let road;
  let route;
  let starts = [];
  let guide;
  let size = 0;
  const icons = Object.fromEntries(Object.entries(signIcons).map(([type, svg]) => [type, drawable(svg, '#14161f')]));

  function resize() {
    const next = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
    if (next === size || !next) return;
    size = canvas.width = canvas.height = next;
  }

  function trace(from, to) {
    const path = new Path2D();
    for (const { x, z } of route.samples.slice(from, to + 1)) path.lineTo(x, z);
    return path;
  }

  const sampleAt = (along) => Math.min(route.samples.length - 1, Math.max(0, Math.round((along / route.length) * (route.samples.length - 1))));

  function drawRoute(place, scale, pixel, tuning) {
    context.lineWidth = (tuning.lineWidth * pixel) / scale;
    context.strokeStyle = tuning.route;
    context.stroke(trace(sampleAt(route.start), sampleAt(route.finish)));
    const passed = sampleAt(Math.min(place.along, route.finish));
    if (passed > sampleAt(route.start)) {
      context.strokeStyle = tuning.driven;
      context.stroke(trace(Math.max(sampleAt(route.start), passed - 80), passed));
    }

    const finish = route.samples[sampleAt(route.finish)];
    const across = (tuning.lineWidth * 1.6 * pixel) / scale;
    context.lineCap = 'butt';
    context.lineWidth = (3 * pixel) / scale;
    context.strokeStyle = tuning.finish;
    context.beginPath();
    context.moveTo(finish.x + Math.cos(finish.heading) * across, finish.z - Math.sin(finish.heading) * across);
    context.lineTo(finish.x - Math.cos(finish.heading) * across, finish.z + Math.sin(finish.heading) * across);
    context.stroke();
  }

  // The way to the chosen place.
  function drawGuide(scale, pixel, tuning) {
    const path = new Path2D();
    for (const [x, z] of guide.points) path.lineTo(x, z);
    context.lineWidth = (tuning.guideWidth * pixel) / scale;
    context.strokeStyle = guide.color;
    context.stroke(path);
  }

  // Starts a little too far away wait at the edge of the map and show the way. From
  // farther away only the chosen place and the goal of the story do.
  function drawStarts(car, scale, pixel, centerY, { startsWithin }) {
    context.setTransform(pixel, 0, 0, pixel, size / 2, size / 2);
    const reach = size / pixel / 2 - RIM;
    const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
    for (const { name, x, z, type, color } of starts) {
      const [dx, dz] = [x - car.x, z - car.z];
      if (Math.hypot(dx, dz) > startsWithin && type !== 'goal' && name !== guide?.name) continue;
      let right = (-(dx * cos - dz * sin) * scale) / pixel;
      let down = (-(dx * sin + dz * cos) * scale + centerY - size / 2) / pixel;
      const far = Math.hypot(right, down) / reach;
      if (far > 1) [right, down] = [right / far, down / far];
      context.globalAlpha = far > 1 ? 0.75 : 1;
      context.fillStyle = color;
      context.beginPath();
      context.arc(right, down, ICON * 0.68, 0, Math.PI * 2);
      context.fill();
      if (icons[type].complete) context.drawImage(icons[type], right - ICON / 2, down - ICON / 2, ICON, ICON);
    }
    context.globalAlpha = 1;
  }

  return {
    setTown(town) {
      road = new Path2D();
      for (const loop of town.edge) {
        loop.forEach(([x, z], i) => road[i ? 'lineTo' : 'moveTo'](x, z));
        road.closePath();
      }
    },
    // The road of the running event, or nothing.
    setRoute: (next) => (route = next),
    // Where events begin and shops are, as { type, color, x, z }.
    setStarts: (next) => (starts = next),
    // The way to follow as { name, points, color }, or nothing.
    setGuide: (next) => (guide = next),
    update(car, place) {
      if (!road || !place) return;
      resize();
      const tuning = data.minimap;
      const scale = size / tuning.range;
      const pixel = size / canvas.clientWidth;
      const centerY = size * (0.5 + tuning.lookAhead / 2);

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, size, size);
      // Left is +x in the world, so x is flipped to put it on the left here.
      context.translate(size / 2, centerY);
      context.rotate(car.heading);
      context.scale(-scale, -scale);
      context.translate(-car.x, -car.z);
      context.lineJoin = context.lineCap = 'round';
      context.fillStyle = tuning.road;
      context.fill(road, 'evenodd');
      if (route) drawRoute(place, scale, pixel, tuning);
      else {
        if (guide) drawGuide(scale, pixel, tuning);
        drawStarts(car, scale, pixel, centerY, tuning);
      }

      context.setTransform(pixel, 0, 0, pixel, size / 2, centerY);
      context.beginPath();
      context.moveTo(0, -9);
      context.lineTo(6.5, 7);
      context.lineTo(0, 3.5);
      context.lineTo(-6.5, 7);
      context.closePath();
      context.lineWidth = 3;
      context.strokeStyle = 'rgb(10 13 19 / 0.9)';
      context.stroke();
      context.fillStyle = tuning.car;
      context.fill();
    },
  };
}
