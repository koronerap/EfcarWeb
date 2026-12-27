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
  const isSaved = (action) => Array.isArray(saved[action]) && saved[action].length;
  for (const action of Object.keys(defaults).filter(isSaved)) {
    const own = saved[action];
    if (!own.every(isCode) || own.some((code) => used.has(code))) return undefined;
    own.forEach((code) => used.add(code));
    set[action] = own;
  }
  // An action added later takes its default, or a default key nobody uses any more
  // if the player has given that one to something else.
  const isFree = (code) => !used.has(code);
  for (const action of Object.keys(defaults).filter((name) => !set[name])) {
    const free = defaults[action].filter(isFree);
    set[action] = free.length ? free : Object.values(defaults).flat().filter(isFree).slice(0, 1);
    if (!set[action].length) return undefined;
    set[action].forEach((code) => used.add(code));
  }
  return Object.fromEntries(Object.keys(defaults).map((action) => [action, set[action]]));
}
