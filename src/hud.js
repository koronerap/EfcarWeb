// In-game gauges.
import sorrowOffIcon from 'lucide-static/icons/cloud-off.svg?raw';
import sorrowOnIcon from 'lucide-static/icons/cloud-rain.svg?raw';
import moneyIcon from 'lucide-static/icons/coins.svg?raw';
import timerIcon from 'lucide-static/icons/timer.svg?raw';
import { data } from './data/index.js';
import { drawStars, formatGoal } from './event-card.js';
import { formatClock, formatNumber, formatSeconds, t } from './i18n.js';
import { createLoadLine } from './load-line.js';
import { createNitroGauge } from './nitro-gauge.js';
import { createSpeedometer } from './speedometer.js';

const PRAISES = 6; // Texts available in the locale files.
const LOST_MESSAGE_SECONDS = 1.5;

export function createHud(ui) {
  const nitroGauge = createNitroGauge(ui);
  const speedometer = createSpeedometer(ui);
  const loadLine = createLoadLine(ui.loadLine);
  ui.moneyIcon.innerHTML = moneyIcon;
  ui.clockIcon.innerHTML = timerIcon;
  let breaks = 0;
  let lostLeft = 0;
  let praised = 0;
  let moneyLeft = 0;
  let noticeLeft = 0;
  let stars = '';
  const setText = (element, text) => element.textContent !== text && (element.textContent = text);

  function replay(element) {
    // Restarts the animation even if the last one is still running.
    element.getAnimations().forEach((animation) => animation.cancel());
    element.classList.remove('shown');
    void element.offsetWidth;
    element.classList.add('shown');
  }

  // The goals of the running event: { type, goals, value, reached }, and `guess` as
  // the text for the next one if somebody bets against the player.
  function showGoals(goal) {
    ui.goalLine.hidden = !goal;
    if (!goal) return;
    const { type, goals, reached, guess } = goal;
    const state = `${goals.length} ${reached}`;
    if (state !== stars) drawStars(ui.goalStars, reached, goals.length);
    stars = state;
    const next = reached < goals.length ? formatGoal(type, goals[reached]) : '';
    const text = guess && next ? t(guess, { points: next }) : next;
    if (guess && text && text !== ui.nextGoal.textContent) replay(ui.nextGoal);
    setText(ui.nextGoal, text);
  }

  // The time left of a drive against the clock. It is lit while drifting slows it down.
  function showClock(countdown, drifting) {
    ui.clock.hidden = !countdown;
    if (!countdown) return;
    const { left, hurry, isOver } = countdown;
    ui.clock.dataset.state = hurry ? 'hurry' : drifting ? 'slow' : '';
    setText(ui.timeLeft, isOver ? t('timeOver') : formatClock(Math.ceil(left)));
  }

  return {
    // Money just came in, so it shows up for a moment.
    earn(amount, total) {
      ui.earned.textContent = `+${formatNumber(amount)}`;
      ui.moneyAmount.textContent = formatNumber(total);
      moneyLeft = data.hud.moneySeconds;
      ui.money.classList.add('shown');
    },
    // The player just switched the sorrow of the drifts on or off.
    showSorrow(on) {
      ui.noticeIcon.innerHTML = on ? sorrowOnIcon : sorrowOffIcon;
      ui.noticeText.textContent = t(on ? 'sorrowOn' : 'sorrowOff');
      ui.notice.hidden = false;
      noticeLeft = data.hud.noticeSeconds;
    },
    // Without a goal the score of the running chain shows up while there is one.
    // `realDt` runs on in slow motion.
    update(car, run, { goal, throttle, countdown }, dt, realDt) {
      showClock(countdown, car.scoreRate > 0);
      nitroGauge.update(car);
      speedometer.update(car, throttle, dt);
      noticeLeft = Math.max(0, noticeLeft - realDt);
      ui.notice.hidden = noticeLeft <= 0;
      moneyLeft = goal ? 0 : Math.max(0, moneyLeft - realDt);
      ui.money.classList.toggle('shown', moneyLeft > 0);
      ui.nearWall.dataset.level = run.nearness;
      if (run.praise > praised) {
        ui.praise.textContent = t(`praise${Math.min(run.praise, PRAISES)}`);
        replay(ui.praise);
      } else if (run.praise < praised) ui.praise.classList.remove('shown');
      praised = run.praise;
      // Only an event or a crash costs something, so a drift that just ends is no loss.
      if (run.breaks > breaks && (goal || run.lastChain.crashed)) lostLeft = LOST_MESSAGE_SECONDS;
      breaks = run.breaks;
      lostLeft = run.chained ? 0 : Math.max(0, lostLeft - dt);
      ui.scoreboard.hidden = !goal && !run.chained && lostLeft <= 0;
      showGoals(goal);
      loadLine.update(run.left);
      const amount = goal ? goal.value : run.chainScore;
      setText(ui.points, goal ? formatGoal(goal.type, amount) : formatNumber(Math.floor(amount)));
      ui.chainBar.style.transform = `scaleX(${run.chainLeft.toFixed(3)})`;
      ui.chainText.classList.toggle('lost', lostLeft > 0);
      const chain = goal?.type === 'chain' ? formatSeconds(run.chainTime) : `x${run.multiplier}`;
      setText(ui.chainText, lostLeft > 0 ? t('chainLost') : run.chained ? chain : '');
    },
  };
}
