// Saved games. Each remembers which chapters are done, which scenes were seen,
// which messages were read, which moves were learned, the money and how far every
// drift event got. The next
// chapter is worked out from that, so chapters added later continue old saves by
// themselves.
import { readValue, saveValue } from '../storage.js';

const KEY = 'saves';

function repair(save, chapters) {
  if (!save || typeof save !== 'object') return null;
  const isResult = (result) => Number.isFinite(result?.best) && Number.isInteger(result.reached);
  const events = Object.fromEntries(Object.entries(save.events ?? {}).filter(([, result]) => isResult(result)));
  return { done: chapters.filter((name) => names(save.done).includes(name)), seen: names(save.seen), read: names(save.read), learned: names(save.learned), money: save.money > 0 ? Math.floor(save.money) : 0, events, garage: save.garage ?? null, playedAt: Number.isFinite(save.playedAt) ? save.playedAt : 0 };
}

const names = (list) => (Array.isArray(list) ? list.filter((name) => typeof name === 'string') : []);

export const nextChapter = (save, chapters) => chapters.find((name) => !save.done.includes(name));

export function createSaves(count, chapters, now = Date.now) {
  const stored = readValue(KEY, {});
  const slots = Array.from({ length: count }, (_, i) => repair(stored.slots?.[i], chapters));
  let last = slots[stored.last] ? stored.last : slots.findIndex(Boolean);

  const write = () => saveValue(KEY, { slots, last });
  function touch(index) {
    slots[index].playedAt = now();
    last = index;
    write();
  }

  return {
    slots,
    // The game played last, or -1.
    get last() {
      return last;
    },
    get firstEmpty() {
      return slots.indexOf(null);
    },
    create(index) {
      slots[index] = { done: [], seen: [], read: [], learned: [], money: 0, events: {}, garage: null, playedAt: 0 };
      touch(index);
    },
    remove(index) {
      slots[index] = null;
      if (last === index) {
        const times = slots.map((save) => save?.playedAt ?? -1);
        last = slots.some(Boolean) ? times.indexOf(Math.max(...times)) : -1;
      }
      write();
    },
    markPlayed: touch,
    markSeen(index, name) {
      const { seen } = slots[index];
      if (!seen.includes(name)) seen.push(name);
      touch(index);
    },
    // A message on the phone.
    markRead(index, name) {
      slots[index].read.push(name);
      write();
    },
    // A move from the tutorial.
    markLearned(index, name) {
      slots[index].learned.push(name);
      write();
    },
    markDone(index, name) {
      const { done } = slots[index];
      if (!done.includes(name)) done.push(name);
      touch(index);
    },
    earn(index, money) {
      slots[index].money += money;
      write();
    },
    // False if there is not enough of it.
    pay(index, money) {
      const save = slots[index];
      if (save.money < money) return false;
      save.money -= money;
      write();
      return true;
    },
    // The cars of this game, in the form of the garage. Until the first visit to a
    // shop there are none and the player drives the car of the story.
    keepGarage(index, garage) {
      slots[index].garage = garage;
      write();
    },
    // Keeps the best result of a drift event and the most goals reached in it.
    markEvent(index, name, value, reached) {
      const { events } = slots[index];
      const before = events[name] ?? { best: 0, reached: 0 };
      events[name] = { best: Math.max(before.best, value), reached: Math.max(before.reached, reached) };
      touch(index);
    },
  };
}
