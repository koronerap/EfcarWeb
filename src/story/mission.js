// What the story does while the player drives around, without any graphics. The
// phone rings until somebody answers it, or messages arrive one after another.
export const chapterOfScene = (chapters, scene) => Object.keys(chapters).find((name) => [chapters[name].scene, chapters[name].ending].includes(scene));

// What the running chapter still wants from a saved game: `call` while the phone
// has to be answered, `goal` once there is a place to drive to, and the messages
// that were not read yet.
export function plan(save, { chapters }) {
  const names = Object.keys(chapters);
  const next = names.find((name) => !save.done.includes(name));
  const chapter = chapters[next];
  const answered = Boolean(chapter?.goal && save.seen.includes(chapter.scene));
  const texts = [...names.filter((name) => save.done.includes(name)).flatMap((name) => chapters[name].after ?? []), ...(answered ? chapter.messages : [])];
  return { chapter: next, call: Boolean(chapter?.goal && !answered), goal: answered ? chapter.goal : undefined, messages: texts.filter((text) => !save.read.includes(text)) };
}

export function createMission({ call, messages: texts }, { call: phone, messages }) {
  const waiting = [...texts];
  let wait = waiting.length || !call ? messages.firstAfter : phone.firstAfter;
  let ringLeft = 0;
  let toneIn = 0;
  return {
    get ringing() {
      return ringLeft > 0;
    },
    // One step of driving. Tells when a tone starts and which message arrived.
    update(dt) {
      if (ringLeft > 0) {
        ringLeft -= dt;
        toneIn -= dt;
        if (ringLeft <= 0) wait = phone.again;
        else if (toneIn <= 0) {
          toneIn += phone.ringEvery;
          return { tone: true };
        }
        return {};
      }
      if (!waiting.length && !call) return {};
      wait -= dt;
      if (wait > 0) return {};
      if (waiting.length) {
        const message = waiting.shift();
        wait = waiting.length || !call ? messages.every : phone.firstAfter;
        return { message };
      }
      ringLeft = phone.ringSeconds;
      toneIn = phone.ringEvery;
      return { tone: true };
    },
  };
}
