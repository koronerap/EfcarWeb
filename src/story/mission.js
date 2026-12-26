// What the story does while the player drives around, without any graphics. The
// phone rings until somebody answers it, or messages arrive one after another.
export const chapterOfScene = (chapters, scene) => Object.keys(chapters).find((name) => [chapters[name].scene, chapters[name].meeting, chapters[name].ending].includes(scene));

// What a saved game remembers once the first scene or call of a chapter is over.
export const openingOf = (chapters, name) => chapters[name].scene ?? name;

// Who calls and writes in a chapter, by the text of the name.
export const callerIn = (chapter) => chapter?.caller ?? 'callerDad';

// Whoever wrote last, with everything this person has written so far.
export function conversation(read, { chapters }) {
  const writer = (text) => {
    const chapter = Object.values(chapters).find(({ messages = [], after = [] }) => [...messages, ...after].includes(text));
    return chapter?.writers?.[text] ?? ((chapter?.after?.includes(text) && chapter.afterCaller) || callerIn(chapter));
  };
  const caller = writer(read.at(-1));
  return { caller, read: read.filter((text) => writer(text) === caller) };
}

// What the running chapter still wants from a saved game: `call` while the phone
// has to be answered, `search` while places have to be found, `goal` once there is a place to drive to, `event` when a drift
// event comes next, `ending` when only the last scene is left, and the messages that
// were not read yet. A chapter with a `meeting` shows that scene at its goal and goes
// on with its event, which needs one star. Without an event its last scene follows, or
// `then` a second drive to another goal.
export function plan(save, { chapters }) {
  const names = Object.keys(chapters);
  const next = names.find((name) => !save.done.includes(name));
  const chapter = chapters[next];
  const answered = Boolean(chapter?.goal && save.seen.includes(openingOf(chapters, next)));
  const met = Boolean(answered && chapter.meeting && save.seen.includes(chapter.meeting));
  const won = met && !chapter.then && (!chapter.event || save.events?.[chapter.event]?.reached > 0);
  const onTheWay = answered && (!met || Boolean(chapter.then));
  const drive = met ? chapter.then : chapter; // To the meeting, or on from there.
  // What is searched for lies in several places. Those of a round come in any order.
  const search = (onTheWay && chapter.search?.map((round) => round.filter((name) => !save.seen.includes(name))).find((round) => round.length)) || [];
  const texts = [...names.filter((name) => save.done.includes(name)).flatMap((name) => chapters[name].after ?? []), ...(onTheWay ? chapter.messages ?? [] : [])];
  return {
    chapter: next,
    call: Boolean(chapter?.goal && !answered),
    search,
    goal: onTheWay && !search.length ? drive.goal : undefined,
    time: onTheWay && !search.length ? drive.time : undefined,
    passenger: onTheWay ? drive.passenger : undefined,
    wears: onTheWay ? drive.wears : undefined,
    event: chapter?.goal && (!met || won) ? undefined : chapter?.event,
    ending: won ? chapter.ending : undefined,
    caller: callerIn(chapter),
    talk: chapter?.talk,
    messages: texts.filter((text) => !save.read.includes(text)),
    pace: onTheWay ? chapter.pace : undefined,
  };
}

// Events of a chapter that the player has not come to yet.
export const hiddenEvents = (save, { chapters }) =>
  Object.values(chapters).filter(({ meeting, event }) => meeting && event && !save.seen.includes(meeting)).map(({ event }) => event);

// Says one line after the other. "wait 2" is a silence of two seconds. `secondsOf`
// tells how long a line takes.
export function createTalk(lines, { pickUpSeconds, lineGap }, secondsOf) {
  let line = 0;
  let nextIn = pickUpSeconds;
  return {
    // Tells which line begins, and when the last one is over.
    update(dt) {
      nextIn -= dt;
      if (nextIn > 0) return {};
      if (line === lines.length) return { ended: true };
      const next = lines[line++];
      const [who, seconds] = next.split(' ');
      if (who === 'wait') {
        nextIn = Number(seconds);
        return {};
      }
      nextIn = secondsOf(next) + lineGap;
      return { line: next };
    },
  };
}

// `talk` are the lines of the call.
export function createMission({ call, talk = [], messages: texts, pace }, { call: phone, messages: usual }, secondsOf) {
  const messages = pace ?? usual;
  const waiting = [...texts];
  let wait = waiting.length || !call ? messages.firstAfter : phone.firstAfter;
  let ringLeft = 0;
  let toneIn = 0;
  let talked; // Seconds since the phone was picked up.
  let running;
  return {
    answer() {
      ringLeft = talked = 0;
      running = createTalk(talk, phone, secondsOf);
    },
    get talked() {
      return talked;
    },
    // Nothing else in the town gets the attention of the player now.
    get busy() {
      return ringLeft > 0 || talked !== undefined;
    },
    get ringing() {
      return ringLeft > 0;
    },
    // One step of driving. Tells when a tone starts, which message arrived, which
    // line of the call begins and when it is over. Nobody calls before `mayRing`.
    update(dt, mayRing = true) {
      if (talked !== undefined) {
        talked += dt;
        const step = running.update(dt);
        if (step.ended) talked = undefined;
        return step;
      }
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
      if (!mayRing) return {};
      ringLeft = phone.ringSeconds;
      toneIn = phone.ringEvery;
      return { tone: true };
    },
  };
}
