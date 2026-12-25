// Small saved values. Storage can be blocked, and the game works without it.
export function readValue(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(`efcar.${key}`)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveValue(key, value) {
  try {
    localStorage.setItem(`efcar.${key}`, JSON.stringify(value));
  } catch {
    // Nothing to do.
  }
}

export function readNumber(key, fallback) {
  const value = readValue(key, fallback);
  return Number.isFinite(value) ? value : fallback;
}
