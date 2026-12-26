// What a passenger or a caller says about the driving, without any graphics. The rules
// are in passengers.json and callers.json: the first one that has held for long enough gets the word.
export function createChatter() {
  const held = {}; // Seconds each rule has been true without a break.
  const again = {}; // Seconds until a rule may speak once more.
  const next = {}; // Which of its texts comes next.
  let quiet = 0;
  let chain = 0; // Seconds the car has been drifting without a break.
  let told = 0; // Parts of the story that are out.
  let since = 0; // Where in this chain the last of them was due.

  return {
    // A new try at an event. The story begins again.
    begin() {
      chain = told = since = 0;
    },
    // `now` is { hit, step, speed }: whether the car just hit something hard, how close
    // to the wall it slides from 0 to 5, and metres per second. In a drift event also
    // its name as `event`, the metres `driven` and those `left`, whether the driver holds the `brake`, and when
    // a goal was `passed` just now, 'next' or 'last' for whether another follows. `chain` is how many
    // seconds the drift goes on. A rule with `parts` is a story: each is due `at` that many seconds of
    // an unbroken drift, and after a break it goes on where it stopped. `broke` is the word for such a
    // break, once the story has begun and the drift lasted that long. `drifted` is
    // the word after any drift of that many seconds. Returns what to say.
    update(now, { rest, rules }, dt) {
      quiet -= dt;
      const lasted = now.chain ? 0 : chain;
      chain = now.chain ?? 0;
      if (lasted) since = 0;
      let said;
      for (const [name, rule] of Object.entries(rules)) {
        const [from, to] = rule.steps ?? [0, Infinity];
        const { drivenWithin = Infinity, leftWithin = Infinity } = rule;
        const inPlace = (now.driven ?? Infinity) <= drivenWithin && (now.left ?? Infinity) <= leftWithin;
        const parts = rule.parts && Object.values(rule.parts);
        const due = parts && told < parts.length ? parts[told].at - (parts[told - 1]?.at ?? 0) : Infinity;
        const moment = rule.hit ? now.hit : parts ? chain - since >= due : rule.broke ? told > 0 && lasted >= rule.broke : rule.drifted ? lasted >= rule.drifted : rule.passed === now.passed;
        const holds = rule.hit || rule.passed || parts || rule.broke || rule.drifted ? moment : inPlace && (!rule.brake || now.brake) && now.speed >= (rule.speed ?? 0) && now.step >= from && now.step <= to;
        held[name] = holds ? (held[name] ?? 0) + dt : 0;
        again[name] = (again[name] ?? 0) - dt;
        if (said || !holds || held[name] < (rule.after ?? 0) || again[name] > 0 || (quiet > 0 && !rule.interrupts)) continue;
        if (parts) {
          said = { ...rule, ...parts[told] };
          told += 1;
          since += due;
          continue;
        }
        // What is only said in this event comes first.
        const texts = [...(rule.during?.[now.event] ?? []), ...rule.texts];
        if (!texts.length) continue;
        const turn = (next[name] ?? 0) % texts.length;
        next[name] = turn + 1;
        again[name] = rule.again;
        said = { ...rule, text: texts[turn] };
      }
      if (said) quiet = rest;
      return said;
    },
  };
}
