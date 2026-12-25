// Tells what the car stands at: a shop, or a drift event with its goals and pay.
import moneyIcon from 'lucide-static/icons/coins.svg?raw';
import starIcon from 'lucide-static/icons/star.svg?raw';
import { controlName } from './control-labels.js';
import { data } from './data/index.js';
import { currentDevice } from './game/input.js';
import { formatNumber, formatSeconds, language, t } from './i18n.js';
import { onSettingsChange } from './settings.js';
import { signIcons } from './sign-icons.js';

export const eventTitle = (name) => t(`event${name[0].toUpperCase()}${name.slice(1)}`);
export const shopTitle = (name) => t(`shop${name[0].toUpperCase()}${name.slice(1)}`);
export const formatGoal = (type, value) => (type === 'points' ? formatNumber(value) : formatSeconds(value));

const element = (tag, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};
const icon = (svg, className = '') => element('i', { innerHTML: svg, className });

// The three stars, filled as far as the goals were reached.
export const drawStars = (box, reached, count) => box.replaceChildren(...Array.from({ length: count }, (_, i) => icon(starIcon, i < reached ? 'won' : '')));

export function createEventCard(ui) {
  let shown = '';
  onSettingsChange(() => (shown = 'old')); // The key may be another one now.
  return {
    // `start` is the event or shop the car stands at, `result` the saved one of the
    // event and `pays` whether money can be earned.
    update(start, { best = 0, reached = 0 } = {}, pays = false) {
      const state = start ? [start.name, best, reached, pays, currentDevice(), language].join() : '';
      if (state === shown) return;
      shown = state;
      ui.eventCard.hidden = !start;
      if (!start) return;
      const { name, type, color } = start;
      // A shop has no goals.
      const { goals = [], money } = start.shop ? {} : data.events.list[name];
      ui.eventCard.style.setProperty('--event', color);
      ui.eventName.replaceChildren(icon(signIcons[type]), start.shop ? shopTitle(name) : eventTitle(name));
      ui.eventGoals.hidden = Boolean(start.shop);
      const task = data.events.list[name]?.load ? 'load' : type;
      ui.eventTask.textContent = start.shop ? '' : t(`task${task[0].toUpperCase()}${task.slice(1)}`);
      ui.eventGoals.replaceChildren(
        ...goals.map((goal, i) => element(
          'li',
          { className: i < reached ? 'won' : '' },
          icon(starIcon),
          element('b', { textContent: formatGoal(type, goal) }),
          ...(pays ? [icon(moneyIcon), element('span', { textContent: formatNumber(money[i] * (i < reached ? data.events.repeatShare : 1)) })] : []),
        )),
      );
      ui.eventBest.replaceChildren(...(best > 0 ? [t('bestScore'), element('b', { textContent: formatGoal(type, best) })] : []));
      const key = element('kbd', { textContent: controlName('interact', currentDevice()).join('') });
      ui.eventStart.replaceChildren(key, t(start.shop ? 'enterShop' : 'startEvent'));
    },
  };
}
