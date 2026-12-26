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

  // Something is in here, but the map does not know where.
  function drawCircles(scale, pixel, { searchFill, searchLine }) {
    for (const { type, x, z, radius, color } of starts) {
      if (type !== 'search') continue;
      context.beginPath();
      context.arc(x, z, radius, 0, Math.PI * 2);
      context.fillStyle = context.strokeStyle = color;
      context.globalAlpha = searchFill;
      context.fill();
      context.globalAlpha = 1;
      context.lineWidth = (searchLine * pixel) / scale;
      context.stroke();
    }
  }

  // The direction a sound came from, on the edge of the map.
  function drawSound(car, sound, pixel, { sound: { degrees, width, icon } }) {
    const [dx, dz] = [sound.x - car.x, sound.z - car.z];
    const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
    const angle = Math.atan2(-(dx * sin + dz * cos), -(dx * cos - dz * sin));
    const half = (degrees * Math.PI) / 360;
    const edge = size / pixel / 2;
    context.setTransform(pixel, 0, 0, pixel, size / 2, size / 2);
    context.globalAlpha = Math.min(1, sound.share * 3);
    context.lineCap = 'butt';
    context.lineWidth = width;
    context.strokeStyle = context.fillStyle = sound.color;
    context.beginPath();
    context.arc(0, 0, edge - width / 2, angle - half, angle + half);
    context.stroke();
    const [x, y] = [Math.cos(angle), Math.sin(angle)].map((part) => part * (edge - width - icon * 0.75));
    context.beginPath();
    context.arc(x, y, icon * 0.68, 0, Math.PI * 2);
    context.fill();
    if (icons.search.complete) context.drawImage(icons.search, x - icon / 2, y - icon / 2, icon, icon);
    context.globalAlpha = 1;
  }

  // Starts a little too far away wait at the edge of the map and show the way. From
  // farther away only the chosen place and the goal of the story do.
  function drawStarts(car, scale, pixel, centerY, { startsWithin }) {
    context.setTransform(pixel, 0, 0, pixel, size / 2, size / 2);
    const reach = size / pixel / 2 - RIM;
    const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
    for (const { name, x, z, type, color, radius } of starts) {
      const [dx, dz] = [x - car.x, z - car.z];
      if (type === 'search' && Math.hypot(dx, dz) < radius) continue; // It is all around the car.
      if (Math.hypot(dx, dz) > startsWithin && type !== 'goal' && type !== 'search' && name !== guide?.name) continue;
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
    // `sound` is where something was heard, as { x, z, color, share } of its time left.
    update(car, place, sound) {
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
        drawCircles(scale, pixel, tuning);
        if (guide) drawGuide(scale, pixel, tuning);
        drawStarts(car, scale, pixel, centerY, tuning);
        if (sound) drawSound(car, sound, pixel, tuning);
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
