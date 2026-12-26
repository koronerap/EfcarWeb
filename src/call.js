// What is said on the phone, or beside the car, while the player drives: the words on
// the screen and the voices. A line is written as "nazim storyFetch", who speaks and the text. A third
// word is another name to show.
import { data } from './data/index.js';
import { t } from './i18n.js';

const DRIVER = 'efe'; // Everybody else may come out of the phone.

export function createCall(ui, sounds) {
  let who;
  let thin = 1; // 1 for the sound of a phone, 0 for somebody beside the car.
  let speaking = 0; // Seconds until the line is spoken.
  let left = 0; // Seconds until its words go away.
  let syllableIn = 0;

  const spokenIn = (text) => t(text).length / data.passengers.lines.lettersPerSecond;
  function stop() {
    if (!who) return;
    who = undefined;
    ui.talk.hidden = true;
  }

  return {
    secondsOf: (line) => spokenIn(line.split(' ')[1]) + data.passengers.lines.staysSeconds,
    say(line, { onPhone = true } = {}) {
      thin = onPhone ? 1 : 0;
      const [person, text, name = `name${person[0].toUpperCase()}${person.slice(1)}`] = line.split(' ');
      who = person;
      speaking = spokenIn(text);
      left = speaking + data.passengers.lines.staysSeconds;
      ui.talkName.textContent = t(name);
      ui.talkWords.textContent = t(text);
      ui.talk.hidden = false;
    },
    update(dt) {
      if (!who) return;
      speaking -= dt;
      left -= dt;
      syllableIn -= dt;
      if (speaking > 0 && syllableIn <= 0) {
        syllableIn = data.characters.motion.syllableSeconds * (0.7 + Math.random() * 0.7);
        sounds.speak(who, 0.35 + Math.random() * 0.65, who === DRIVER ? 0 : thin);
      }
      if (left <= 0) stop();
    },
    stop,
  };
}
