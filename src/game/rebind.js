// Pure rules for changing keys. A set lists the codes of every action, and the
// first one is shown to the player.

// Gives `code` to an action. Whoever had it as its main key gets the old key
// instead, so no action is ever left without one.
export function rebind(set, action, code) {
  const next = Object.fromEntries(Object.entries(set).map(([name, codes]) => [name, [...codes]]));
  const [old] = set[action];
  for (const [name, codes] of Object.entries(next)) {
    if (name === action || !codes.includes(code)) continue;
    if (codes[0] === code) codes[0] = old;
    else next[name] = codes.filter((other) => other !== code);
  }
  next[action] = [code, ...set[action].slice(1).filter((other) => other !== code)];
  return next;
}

// Saved keys may be damaged or older than the game's actions.
export function repairKeys(saved, defaults, isCode) {
  if (!saved || typeof saved !== 'object') return undefined;
  const set = {};
  const used = new Set();
  for (const [action, codes] of Object.entries(defaults)) {
    const own = Array.isArray(saved[action]) && saved[action].length ? saved[action] : codes;
    if (!own.every(isCode) || own.some((code) => used.has(code))) return undefined;
    own.forEach((code) => used.add(code));
    set[action] = own;
  }
  return set;
}
