// The ACES film curve of the last step, backwards. Sky and fog are chosen as they
// look on the screen, so they need the light that the curve turns into that colour.
const INTO = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]];
const OUT = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const BRIGHTER = 0.6; // The curve of three.js lifts the light by one over this.

const times = (rows, [x, y, z]) => rows.map(([a, b, c]) => a * x + b * y + c * z);

function invert([[a, b, c], [d, e, f], [g, h, i]]) {
  const size = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    [e * i - f * h, c * h - b * i, b * f - c * e],
    [f * g - d * i, a * i - c * g, c * d - a * f],
    [d * h - e * g, b * g - a * h, a * e - b * d],
  ].map((row) => row.map((value) => value / size));
}
const [fromInto, fromOut] = [invert(INTO), invert(OUT)];

export function filmCurve(light, exposure) {
  const film = times(INTO, light.map((value) => (value * exposure) / BRIGHTER)).map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081));
  return times(OUT, film).map((value) => Math.min(1, Math.max(0, value)));
}

// Three linear numbers of a colour on the screen become the light for them.
export function lightFor(shown, exposure) {
  const film = times(fromOut, shown).map((y) => {
    const [a, b, c] = [1 - 0.983729 * y, 0.0245786 - 0.432951 * y, -0.000090537 - 0.238081 * y];
    return (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  });
  return times(fromInto, film).map((value) => Math.max(0, (value * BRIGHTER) / exposure));
}

// A linear colour as a tint that changes the colours of the picture, but not how bright it is.
export function tintOf([r, g, b]) {
  const level = r * 0.2126 + g * 0.7152 + b * 0.0722;
  return [r, g, b].map((value) => value / level);
}
