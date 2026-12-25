// What a passenger or a caller says about the driving, without any graphics. The rules
// are in passengers.json and callers.json: the first one that has held for long enough gets the word.
export function createChatter() {
  const held = {}; // Seconds each rule has been true without a break.
  const again = {}; // Seconds until a rule may speak once more.
  const next = {}; // Which of its texts comes next.
  let quiet = 0;

  return {
    // `now` is { hit, step, speed }: whether the car just hit something hard, how close
    // to the wall it slides from 0 to 5, and metres per second. In a drift event also
    // its name as `event`, the metres `driven` and those `left`, whether the driver holds the `brake`, and when
    // a goal was `passed` just now, 'next' or 'last' for whether another follows. Returns what to say.
    update(now, { rest, rules }, dt) {
      quiet -= dt;
      let said;
      for (const [name, rule] of Object.entries(rules)) {
        const [from, to] = rule.steps ?? [0, Infinity];
        const { drivenWithin = Infinity, leftWithin = Infinity } = rule;
        const inPlace = (now.driven ?? Infinity) <= drivenWithin && (now.left ?? Infinity) <= leftWithin;
        const moment = rule.hit ? now.hit : rule.passed && rule.passed === now.passed;
        const holds = rule.hit || rule.passed ? moment : inPlace && (!rule.brake || now.brake) && now.speed >= (rule.speed ?? 0) && now.step >= from && now.step <= to;
        held[name] = holds ? (held[name] ?? 0) + dt : 0;
        again[name] = (again[name] ?? 0) - dt;
        if (said || !holds || held[name] < (rule.after ?? 0) || again[name] > 0 || (quiet > 0 && !rule.interrupts)) continue;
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
