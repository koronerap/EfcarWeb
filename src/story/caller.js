// Somebody on the phone during a drift event who has a word for the driving. What they
// say and when is in callers.json.
import { data } from '../data/index.js';
import { createChatter } from './chatter.js';

export function createCaller(call) {
  let name;
  let chatter;
  let passed = 0;

  return {
    // Starts over with every try. Nobody calls without a name.
    begin(who) {
      name = data.callers[who] && who;
      chatter = createChatter();
      passed = 0;
      call.stop();
    },
    // One step of driving in real seconds. `reached` of the `goals` are done so far.
    listen({ reached, goals, ...now }, dt) {
      if (!name) return;
      call.update(dt);
      const goal = reached > passed && (reached < goals ? 'next' : 'last');
      passed = reached;
      const { talk, voice } = data.callers[name];
      const said = chatter.update({ ...now, passed: goal }, talk, dt);
      if (said) call.say(`${voice} ${said.text}`);
    },
  };
}
