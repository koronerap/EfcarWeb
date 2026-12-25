// The list of saved games. Deleting and replacing ask first.
import filmIcon from 'lucide-static/icons/clapperboard.svg?raw';
import moneyIcon from 'lucide-static/icons/coins.svg?raw';
import deleteIcon from 'lucide-static/icons/trash-2.svg?raw';
import { formatDate, formatNumber, t } from './i18n.js';
import { nextChapter } from './story/saves.js';

export const chapterTitle = (name) => t(`chapter${name[0].toUpperCase()}${name.slice(1)}`);
export const chapterNumber = (name, chapters) => t('chapter', { number: chapters.indexOf(name) + 1 });

const element = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};

export function createSavesScreen(ui, { saves, chapters, scenes, menu, onPlay, onNew, onWatch }) {
  let replacing = false;
  let asking = -1; // Slot whose question is open.

  function ask(index) {
    asking = index;
    draw();
    ui.saveList.children[index].querySelector('.row button:last-child').focus();
  }

  function stopAsking() {
    const index = asking;
    asking = -1;
    draw();
    ui.saveList.children[index].querySelector('button').focus();
  }

  function question(index) {
    const cancel = element('button', { type: 'button', textContent: t('cancel'), onclick: stopAsking });
    const confirm = element('button', { type: 'button', textContent: t(replacing ? 'replace' : 'delete') });
    confirm.addEventListener('click', () => {
      asking = -1;
      if (replacing) return onNew(index);
      saves.remove(index);
      draw();
      menu.selectFirst();
    });
    return [element('p', { textContent: t(replacing ? 'askReplace' : 'askDelete') }), element('div', { className: 'row' }, confirm, cancel)];
  }

  function card(save, index) {
    if (!save) {
      const start = element('button', { type: 'button', className: 'slot', onclick: () => onNew(index) }, element('b', { textContent: t('emptySlot') }), element('span', { textContent: t('newGame') }));
      return element('li', {}, start);
    }
    if (asking === index) return element('li', { className: 'asking' }, ...question(index));
    const next = nextChapter(save, chapters);
    const play = element(
      'button',
      { type: 'button', className: 'slot', onclick: () => (replacing ? ask(index) : onPlay(index)) },
      element('b', { textContent: next ? `${chapterNumber(next, chapters)}: ${chapterTitle(next)}` : t('free') }),
      element('span', { textContent: formatDate(save.playedAt) }),
      element('span', { className: 'amount' }, element('i', { innerHTML: moneyIcon }), formatNumber(save.money)),
    );
    if (replacing) return element('li', {}, play);
    const seen = Object.keys(scenes).filter((name) => save.seen.includes(name));
    const watch = seen.length ? [element('button', { type: 'button', className: 'icon', innerHTML: filmIcon, title: t('scenes'), ariaLabel: t('scenes'), onclick: () => showScenes(seen) })] : [];
    const remove = element('button', { type: 'button', className: 'icon', innerHTML: deleteIcon, title: t('delete'), ariaLabel: t('delete'), onclick: () => ask(index) });
    return element('li', {}, play, ...watch, remove);
  }

  // The scenes of a saved game, to watch them again.
  function showScenes(seen) {
    ui.sceneList.replaceChildren(...seen.map((name) => element('button', { type: 'button', textContent: chapterTitle(name), onclick: () => onWatch(name) })));
    menu.open('scenes');
  }

  function draw() {
    ui.savesTitle.textContent = t(replacing ? 'newGame' : 'savedGames');
    ui.savesHint.hidden = !replacing;
    ui.saveList.replaceChildren(...saves.slots.map(card));
  }

  return {
    // `replace` picks a slot for a new game when none is empty.
    open({ replace = false } = {}) {
      replacing = replace;
      asking = -1;
      draw();
      menu.open('saves');
    },
    draw,
  };
}
