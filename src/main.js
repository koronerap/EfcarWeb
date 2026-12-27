import * as THREE from 'three';
import backIcon from 'lucide-static/icons/arrow-left.svg?raw';
import skipIcon from 'lucide-static/icons/skip-forward.svg?raw';
import moneyIcon from 'lucide-static/icons/coins.svg?raw';
import starIcon from 'lucide-static/icons/star.svg?raw';
import { createCabin } from './cabin/cabin.js';
import { CLUSTERS } from './cabin/dials.js';
import { createDriftFollower } from './audio/drift-follower.js';
import { resumeOnInteraction } from './audio/context.js';
import { createMusic } from './audio/music.js';
import { createSounds } from './audio/sounds.js';
import { data, onDataChange } from './data/index.js';
import { createWeather, updateWeather } from './game/atmosphere.js';
import { autopilot } from './game/autopilot.js';
import { chooseLevel, createTuner } from './game/auto-quality.js';
import { createCarModel } from './game/car-model.js';
import { createDriveCamera } from './game/drive-camera.js';
import { createCarState, driftAngle, updateCar } from './game/driving.js';
import { createFinish } from './game/finish.js';
import { currentPad, listenForInput, readInput, releaseKeys } from './game/input.js';
import { createRain } from './game/rain.js';
import { clamp, mix } from './game/math.js';
import { createLightning } from './game/lightning.js';
import { createRun, isPerfect, updateRun } from './game/run.js';
import { createShowcaseCamera } from './game/showcase.js';
import { createSpeedBlur } from './game/speed-blur.js';
import { locate, pointAt } from './game/track.js';
import { createTutorial } from './game/tutorial.js';
import { createTyreEffects } from './game/tyre-effects.js';
import { createCrashEffects } from './game/crash-effects.js';
import { createExhaust } from './game/exhaust.js';
import { settle } from './game/footing.js';
import { createWorld } from './game/world.js';
import { cleanPlate } from './game/number-plate.js';
import { STORY_VEHICLE, vehicle } from './game/vehicles.js';
import { createGarageCamera } from './garage/camera.js';
import { createPhotos } from './garage/photos.js';
import { createGarageScreen } from './garage/screen.js';
import { createGarage } from './garage/store.js';
import { createBigMap } from './big-map.js';
import { createEventCard, drawStars, formatGoal } from './event-card.js';
import { createHints } from './hints.js';
import { createLoadingScreen } from './loading-screen.js';
import { createHud } from './hud.js';
import { formatNumber, onLanguageChange, t, translatePage } from './i18n.js';
import { createMenu, createPadSteps } from './menu.js';
import { createMinimap } from './minimap.js';
import { createPhone } from './phone.js';
import { createCall } from './call.js';
import { createCaller } from './story/caller.js';
import { createCountdown, secondsFor, wayLength } from './story/countdown.js';
import { createMissionTitle } from './mission-title.js';
import { createPicture } from './picture/picture.js';
import { chapterNumber, chapterTitle, createSavesScreen } from './saves-screen.js';
import { onSettingsChange, settings } from './settings.js';
import { createSettingsScreen } from './settings-screen.js';
import { createCutscene } from './story/cutscene.js';
import { createDriver } from './story/driver.js';
import { createLoosePart } from './story/loose-part.js';
import { createRoofLoad } from './story/roof-load.js';
import { conversation, createMission, hiddenEvents, openingOf, plan } from './story/mission.js';
import { createPassenger } from './story/passenger.js';
import { createSearch } from './story/search.js';
import { createSearchStage } from './story/search-stage.js';
import { createSaves, nextChapter } from './story/saves.js';
import { chainPay, closeRoads, createRoute, eventPay, goalsReached, measures, nearestSpot } from './town/events.js';
import { createGuide } from './town/guide.js';
import { loadKit, loadLife } from './town/kit.js';
import { createTown, keepInTown } from './town/roads.js';

const MAX_FRAME = 0.1;
const MEASURE_FRAMES = 6; // At least this many, to find out how fast this computer is, and
const MEASURE_SECONDS = 0.7; // no longer than this, since a graphics card takes a while to wake up.
const TOWN = 'town'; // Where the game is played.
const REBUILD_DELAY = 200;
const idleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const parkedInput = { ...idleInput, brake: 0.6 };
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map((element) => [element.id, element]));

translatePage();
ui.back.innerHTML = backIcon;
ui.skipScene.innerHTML = skipIcon;
let onMusicSource = () => {};
const music = createMusic(ui, () => onMusicSource());
const sounds = createSounds(ui.effects);
resumeOnInteraction();
onDataChange('audio', music.refresh);
onDataChange('sounds', sounds.refresh);

const loading = createLoadingScreen(ui);

let problem = 'noWebgl';
async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas: ui.view }); // The picture smooths its own edges.
  problem = 'loadFailed';
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.localClippingEnabled = true; // The driver's view cuts the car open.
  const picture = createPicture(renderer);

  const car = createCarState();
  const world = createWorld(renderer);
  const model = await createCarModel();
  const tyres = createTyreEffects(world.scene);
  const getPaint = () => (model.design?.colors ?? data.car.colors).paint;
  const crashes = createCrashEffects(world.scene, getPaint);
  const exhaust = createExhaust(world.scene, model);
  // Players who ask their system for less motion get no shake or blur.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chase = createDriveCamera({ body: model.body, calm });
  const speedBlur = createSpeedBlur();
  const hud = createHud(ui);
  const hints = createHints(ui);
  const eventCard = createEventCard(ui);
  const phone = createPhone(ui);
  const missionTitle = createMissionTitle(ui);
  const minimap = createMinimap(ui.map);
  const rain = createRain();
  const weather = createWeather();
  const lightning = createLightning();
  const dark = { flash: 0 };
  const call = createCall(ui, sounds);
  const caller = createCaller(call); // Rides along on the phone in some events.
  const preview = { mood: null, passenger: '' }; // The developer panel can hold the weather here, and offer somebody a lift.
  world.scene.add(model.root, model.neon, rain.mesh);
  const cabin = createCabin({ renderer, picture, model, world, getPaint });
  const driver = createDriver(model, cabin);
  const passenger = createPassenger({ model, cabin, sounds, ui });
  const loosePart = createLoosePart(world.scene, model);
  const roofLoad = createRoofLoad(world.scene, model);
  const searchStage = createSearchStage(world.scene, call.secondsOf);
  const cutscene = createCutscene({ scene: world.scene, world, ui, sounds, music, model, roofLoad, car, calm, getPaint });
  const showcase = createShowcaseCamera({ calm });
  const finish = createFinish({ calm });
  const garageCamera = createGarageCamera({ calm });
  function factoryParts(name) {
    const own = Object.entries(model.choices(name)).filter(([, variants]) => variants.includes('none') || variants.includes('stock'));
    return { ...Object.fromEntries(own.map(([slot, variants]) => [slot, variants.includes('none') ? 'none' : 'stock'])), ...data.vehicles[name].parts };
  }
  // The cars of the main menu, or with `keep` those of a saved game.
  const makeGarage = (keep) => createGarage({
    ...keep,
    max: data.garage.maxCars,
    choices: Object.fromEntries(Object.keys(data.vehicles).map((name) => [name, model.choices(name)])),
    names: { finish: Object.keys(data.garage.finishes), pattern: Object.keys(data.garage.patterns) },
    ranges: data.garage.stance,
    mayMiss: Object.keys(data.garage.colors).filter((name) => data.garage.colors[name].includes('none')),
    cleanPlate,
    // A new coupe starts as the car of the story looks, the others as they left the factory.
    standard: (name) => ({
      parts: { ...data.car.parts, ...(name === STORY_VEHICLE ? {} : factoryParts(name)) },
      colors: Object.fromEntries(Object.keys(data.garage.colors).map((color) => [color, { flame: data.car.flame.color, smoke: data.world.smoke.color, ...data.vehicles[name].colors }[color] ?? data.car.colors[color]])),
      finish: Object.keys(data.garage.finishes)[0],
      pattern: data.car.pattern,
      stance: { ...data.car.stance },
      plate: data.car.plate,
    }),
  });

  const { saveSlots, scenes } = data.story;
  const chapters = Object.keys(data.missions.chapters);
  const saves = createSaves(saveSlots, chapters);
  let slot = -1; // The saved game being played, or -1 for free driving.

  // title: the car drives itself behind the menu, film: a story scene,
  // garage: the car stands still behind the garage menus,
  // drive, pause, and result: the car rolls to a stop behind the score.
  let mode = 'title';
  let level; // null is the open lot.
  let track;
  let place;
  let run;
  let event; // The running drift event with its route and barriers.
  let tour; // The route of the car behind the main menu.
  let tours = 0;
  let starts = []; // Where the events begin.
  let nearby; // The start the car stands at.
  let tutorial; // Only until its chapter is done.
  let chosen; // The place picked on the map.
  let way; // The line to it, or to the goal of the story.
  let mission; // What the story wants in the open town: { chapter, goal, search, phone }.
  let search; // The places the story looks for now, and the talk with whoever is there.

  function setMode(next) {
    mode = next;
    world.setStudio(mode === 'garage' ? data.garage.light : undefined);
    if (mode === 'garage') ui.menu.dataset.garage = '';
    else if (mode !== 'film') delete ui.menu.dataset.garage;
    ui.hud.hidden = mode !== 'drive';
    if (mode !== 'drive') music.setRadio();
    if (mode !== 'drive' && mode !== 'pause') call.stop();
    if (mode !== 'drive' && mode !== 'film') missionTitle.hide();
    if (!isDriving()) searchStage.hide();
    if (mode !== 'garage' && mode !== 'film') ui.balance.hidden = true;
    ui.menu.inert = mode === 'film'; // No second click while the screen goes dark.
    releaseKeys();
  }

  const menu = createMenu(ui, { onRootBack: (screen) => (screen === 'pause' || screen === 'map' ? resume() : visited ? leaveShop() : screen === 'garage' && leaveMenu(showTitle)) });
  const curtain = (from, to, seconds = data.showcase.curtainSeconds) => ui.curtain.animate([{ opacity: from }, { opacity: to }], { duration: seconds * 1000, fill: 'forwards' }).finished;

  // The weather never gets better than this, however the car is driven.
  function calmestMood() {
    if (mode === 'title') return data.showcase.mood;
    if (event) return event.tuning.mood;
    return mission?.goal || search ? data.missions.chapters[mission.chapter].mood : 0;
  }

  // The route that counts how far the car has come.
  const routeNow = () => event?.route ?? (mode === 'title' ? tour : undefined);

  // Whether the things of the flat are tied on the roof.
  const isLoaded = () => (mode === 'drive' || mode === 'pause') && Boolean(event?.tuning.load || preview.load);
  async function tieLoad() {
    if (!isLoaded()) return void roofLoad.hide();
    run.left ??= [...data.load.order];
    return roofLoad.show(run.left).catch(console.error);
  }

  const clearEffects = () => [tyres, crashes, exhaust].forEach((effects) => effects.clear());

  // Everything as it is before driving off at a spot.
  function reset({ x = 0, z = 0, heading = 0, speed = 0 } = {}) {
    finish.end();
    Object.assign(car, createCarState(), { x, z, heading, speed, travel: heading, nitro: data.driving.nitro.startAmount });
    place = routeNow() && locate(routeNow(), x, z, event && { along: event.route.start }); // Laps pass here again.
    run = createRun(event?.tuning.load && data.load.order);
    tieLoad();
    searchStage.hide();
    caller.begin(event?.tuning.caller);
    passenger.begin();
    tutorial = undefined;
    nearby = undefined;
    const save = saves.slots[slot];
    if (event && save && chapterOf(event.name) === data.tutorial.chapter) tutorial = createTutorial(save.learned, (move) => saves.markLearned(slot, move));
    Object.assign(weather, createWeather());
    updateWeather(weather, calmestMood(), data.atmosphere, Infinity);
    clearEffects();
    settle(car, vehicle.body);
    chase.snap(car);
    model.update(car, idleInput, 0);
  }

  // The chapter that is still to be done in an event.
  const chapterOf = (name) => {
    const next = slot >= 0 && plan(saves.slots[slot], data.missions);
    return next?.event === name ? next.chapter : undefined;
  };

  let townKit;
  let loadingTown;
  const loadTown = () => (loadingTown ??= loadKit().then((kit) => (townKit = kit), (error) => {
    loadingTown = undefined; // The next try loads it again.
    throw error;
  }));

  let town;
  let findWay;
  const getTown = () => (town ??= createTown(data.map));

  function load(name) {
    level = name;
    track = name === TOWN ? getTown() : undefined;
    world.setTrack(track, townKit);
    if (name !== TOWN) return setEvent();
    minimap.setTown(track);
    showStarts();
  }

  // Reads the events again, since the developer panel can change them.
  function showStarts() {
    starts = [];
    // Free driving has the garage of the main menu instead of the shops.
    for (const [name, { at, color }] of slot < 0 ? [] : Object.entries(data.shops.places)) {
      const [x, z] = at.split(' ').map(Number);
      starts.push({ name, type: name, shop: true, color, x, z });
    }
    const hidden = slot < 0 ? [] : hiddenEvents(saves.slots[slot], data.missions);
    for (const [name, tuning] of Object.entries(data.events.list)) {
      if (hidden.includes(name)) continue;
      try {
        const route = createRoute(getTown(), tuning, data.events.road);
        starts.push({ name, type: tuning.type, color: data.events.colors[tuning.type], ...pointAt(route, route.start) });
      } catch (error) {
        console.error(error); // A half-typed route leaves out one event.
      }
    }
    if (mission?.goal) starts.push({ name: mission.goal, type: 'goal', ...goalPlace(), color: data.missions.goals[mission.goal].color });
    // Nothing in the town shows these. That is what the search is for.
    const searches = search ? Object.entries(search.circles).map(([name, circle]) => ({ name, type: 'search', color: data.missions.search.places[name].color, ...circle })) : [];
    world.events?.showStarts(starts);
    starts.push(...searches);
    minimap.setStarts(starts);
  }

  function goalPlace(key = 'at', goal = mission.goal) {
    const [x, z, degrees = 0] = data.missions.goals[goal][key].split(' ').map(Number);
    return { x, z, heading: (degrees * Math.PI) / 180 };
  }

  // Works out what the story wants next. What is already running goes on.
  function continueMission() {
    const save = saves.slots[slot];
    const next = save && plan(save, data.missions);
    const state = next && [slot, next.chapter, next.call, next.goal, next.search, next.event, next.ending].join();
    if (state !== mission?.state) {
      mission = next && { ...next, state, phone: createMission(next, data.missions, call.secondsOf) };
      search = next?.search.length ? createSearch(Object.fromEntries(next.search.map((name) => [name, searchStage.spot(name)])), data.missions, call.secondsOf) : undefined;
    }
    phone.hide();
    call.stop();
  }

  // The phone and the way to the goal, only while driving freely.
  function updateMission(dt, slowDt) {
    if (!mission || event) return phone.update({ ringing: false, read: [] }, 0);
    const save = saves.slots[slot];
    call.update(dt);
    if (search && !mission.phone.busy) lookAround(dt);
    if (search?.talk) return;
    const { tone, message, line, ended } = mission.phone.update(dt, mayRing());
    if (line) call.say(line);
    if (ended) return beginMission();
    if (tone) sounds.cue('ring');
    if (message) {
      saves.markRead(slot, message);
      phone.buzz();
      sounds.cue('message');
    }
    const { ringing, talked, busy } = mission.phone;
    music.setRadio(busy ? { radio: 0, volume: data.missions.call.musicVolume } : undefined);
    phone.update({ ringing, talked, ...(busy ? { caller: mission.caller, read: [] } : conversation(save.read, data.missions)) }, dt);
    if (!mission.goal) return;
    if (mission.time && !watchTime(slowDt, dt)) return;
    const spot = goalPlace();
    const { near, stopSpeed, redWithin } = data.missions.goals[mission.goal];
    const away = Math.hypot(spot.x - car.x, spot.z - car.z);
    // The light of the story is red for whoever comes to it.
    if (redWithin) world.holdSignal(away < redWithin && spot, 'RED');
    if (away < near && car.speed < (stopSpeed ?? Infinity)) reachGoal();
  }

  // A chapter can keep its call until the car is far enough away from its goal.
  function mayRing() {
    const { goal, callFrom = 0 } = data.missions.chapters[mission.chapter] ?? {};
    if (!callFrom) return true;
    const spot = goalPlace('at', goal);
    return Math.hypot(spot.x - car.x, spot.z - car.z) > callFrom;
  }

  // The clock of a drive in time. It starts with the drive, slows down with the game,
  // and when it runs out only this drive begins again. False once it has run out.
  function watchTime(dt, realDt) {
    if (!mission.countdown) {
      findWay ??= createGuide(getTown());
      mission.from ??= { x: car.x, z: car.z, heading: car.heading };
      mission.countdown = createCountdown(secondsFor(wayLength(findWay(mission.from, goalPlace())), mission.time), data.missions.countdown);
    }
    const { tick, again } = mission.countdown.update(car, dt, realDt);
    if (tick) sounds.cue('tick');
    if (again) {
      mission.countdown = undefined;
      goTo(undefined, mission.from);
    }
    return Boolean(mission.countdown && !mission.countdown.isOver);
  }

  // What is heard while drifting in a circle, and the talk with whoever stands there.
  function lookAround(dt) {
    const { heard, line, found } = search.update({ x: car.x, z: car.z, speed: car.speed, drifting: car.scoreRate > 0 }, dt);
    if (heard) {
      const { x, z } = searchStage.spot(heard);
      const right = (z - car.z) * Math.sin(car.heading) - (x - car.x) * Math.cos(car.heading);
      sounds.cue(data.missions.search.places[heard].sound, 1, right / (Math.hypot(x - car.x, z - car.z) || 1));
    }
    if (search.talk) music.setRadio({ radio: 0, volume: data.missions.call.musicVolume });
    if (line) call.say(line, { onPhone: false });
    if (!found) return;
    saves.markSeen(slot, found);
    music.setRadio();
    continueMission();
    showStarts();
  }

  // The circle to drive to. It stays the same one until the car gets there.
  function nextCircle() {
    const circles = starts.filter(({ type }) => type === 'search');
    const away = ({ x, z }) => Math.hypot(x - car.x, z - car.z);
    if (circles.some((circle) => away(circle) < circle.radius)) return undefined;
    return circles.find(({ name }) => name === way?.name) ?? circles.sort((a, b) => away(a) - away(b))[0];
  }

  // Leads to the place picked on the map, or to the goal or the event of the story.
  let guideIn = 0;
  function updateGuide(dt) {
    const target = event ? undefined : starts.find(({ name }) => name === chosen) ?? starts.find(({ type }) => type === 'goal') ?? nextCircle() ?? starts.find(({ name }) => slot >= 0 && name === mission?.event);
    if (target && Math.hypot(target.x - car.x, target.z - car.z) < (target.radius ?? data.minimap.arrivedAt)) {
      if (target.name === chosen) chosen = undefined;
      way = undefined;
      return minimap.setGuide();
    }
    guideIn -= dt;
    if (target && way?.name === target.name && guideIn > 0) return;
    guideIn = data.minimap.guideEvery;
    findWay ??= createGuide(getTown());
    way = target && { name: target.name, color: target.color, points: findWay(car, target) };
    minimap.setGuide(way);
  }

  // On the phone, or with somebody beside the car.
  const isTalking = () => Boolean(mission?.phone.busy || search?.talk);

  // Tells about these keys once there is a town to drive around in.
  const FREE_HINTS = ['map', 'view'];
  function freeHint(save) {
    if (mission?.goal && !event) {
      const { redWithin } = data.missions.goals[mission.goal];
      const { x, z } = goalPlace();
      if (redWithin && Math.hypot(x - car.x, z - car.z) < redWithin) return { hint: 'stop', done: false };
    }
    if (!save?.done.includes(data.tutorial.chapter) || event || nearby || isTalking()) return undefined;
    const listening = search?.hint(car);
    if (listening) return { hint: listening, done: false };
    return { hint: FREE_HINTS.find((name) => !save.learned.includes(name)), done: false };
  }
  const learn = (name) => slot >= 0 && !saves.slots[slot].learned.includes(name) && saves.markLearned(slot, name);

  // The driver's view waits for the cockpit to arrive.
  const isDriving = () => mode === 'drive' || mode === 'pause' || mode === 'finish' || mode === 'result';
  const wantedView = () => (settings.view === 'driver' && !cabin.ready ? Object.keys(data.camera.views)[0] : settings.view);
  const isInside = () => isDriving() && !finish.active && chase.view === 'driver';

  function toggleSorrow() {
    settings.sorrow = !settings.sorrow;
    hud.showSorrow(settings.sorrow);
  }

  function changeView() {
    settings.nextView();
    learn('view');
  }

  // The map of the town, from the road or from the pause menu.
  function openMap() {
    if (mode === 'pause' && ui.menu.dataset.open === 'map') return resume();
    if ((mode !== 'drive' && mode !== 'pause') || event || level !== TOWN) return;
    const root = mode === 'drive';
    if (root) setMode('pause');
    learn('map');
    bigMap.open({ town: track, starts, car, chosen: way?.name, way, save: saves.slots[slot] }, { root, closable: root });
  }

  // The call is over and the player knows where to go.
  function beginMission() {
    const { chapter } = mission;
    saves.markSeen(slot, openingOf(data.missions.chapters, chapter));
    music.setRadio();
    continueMission();
    showStarts();
    missionTitle.show(chapterTitle(chapter));
  }

  // The car reached the goal: the end of the chapter, or a meeting before its event.
  function reachGoal() {
    const { chapter } = mission;
    const { goal, meeting, event: next, then } = data.missions.chapters[chapter];
    if (!meeting || saves.slots[slot].seen.includes(meeting)) return endChapter(chapter);
    film(meeting, () => {
      saves.markSeen(slot, meeting);
      if (next) play(next);
      else if (then) play(undefined, goalPlace('exit', goal));
      else endChapter(chapter);
    }, { title: false });
  }

  // The last scene of the chapter, and what it brought.
  function endChapter(name) {
    const { ending, goal, exit = goal, gift = 0, giftName = 'endingGift' } = data.missions.chapters[name];
    const spot = goalPlace('exit', exit);
    film(ending, () => {
      saves.markSeen(slot, ending);
      saves.earn(slot, gift);
      saves.markDone(slot, name);
      play(undefined, spot);
      showEnding(name, gift, giftName);
    }, { title: false });
  }

  function showEnding(name, gift, giftName) {
    const save = saves.slots[slot];
    const events = Object.entries(data.events.list);
    const stars = events.reduce((sum, [event]) => sum + (save.events[event]?.reached ?? 0), 0);
    ui.endingChapter.textContent = t('endingDone', { chapter: chapterNumber(name, chapters) });
    ui.endingTitle.textContent = chapterTitle(name);
    ui.endingMoney.parentElement.hidden = !gift;
    ui.endingMoneyName.textContent = t(giftName);
    ui.endingMoney.innerHTML = `<i>${moneyIcon}</i>`;
    ui.endingMoney.append(formatNumber(gift));
    ui.endingStars.innerHTML = `<i>${starIcon}</i>`;
    ui.endingStars.append(t('share', { part: stars, whole: events.reduce((sum, [, { goals }]) => sum + goals.length, 0) }));
    ui.endingCars.textContent = t('share', { part: new Set(playerCars().cars.map((own) => own.vehicle)).size || 1, whole: Object.keys(data.vehicles).length });
    const next = nextChapter(save, chapters);
    ui.endingNext.textContent = next || !data.missions.coming ? '' : t('endingNext', { title: chapterTitle(data.missions.coming) });
    setMode('result');
    menu.open('ending', { root: true });
  }

  // Closes the roads for an event, or opens them again without a name.
  function setEvent(name) {
    event = undefined;
    const tuning = data.events.list[name];
    if (tuning) {
      const route = createRoute(getTown(), tuning, data.events.road);
      event = { name, tuning, route, ...closeRoads(getTown(), route, data.events.barrier) };
      world.events.close(event);
    } else world.events?.open();
    minimap.setRoute(event?.route);
  }

  function dressCar(look) {
    model.showFlames(false);
    model.dress(look);
    tyres.dyeSmoke(look?.colors.smoke);
  }

  // The cars of the running saved game.
  let owned;
  function playerCars() {
    if (owned?.save !== saves.slots[slot]) {
      const index = slot;
      const save = saves.slots[index];
      owned = { save, cars: makeGarage({ read: () => save.garage, save: (value) => saves.keepGarage(index, value) }) };
    }
    return owned.cars;
  }

  // Without a car of their own the player has the one of the story.
  function dressPlayer() {
    dressCar((slot < 0 ? garage : playerCars())?.current);
  }

  // Starts driving from behind a black screen: an event, or freely from a spot.
  function play(name, spot = getTown().spawn) {
    setMode('drive');
    menu.close();
    dressPlayer();
    const isNew = level !== TOWN;
    continueMission();
    if (isNew) load(TOWN);
    else showStarts();
    setEvent(name);
    world.holdSignal();
    loosePart.show(Boolean(event && data.missions.chapters[chapterOf(name)]?.part));
    reset(event ? pointAt(event.route, event.route.start) : spot);
    sounds.start();
    openDrive(isNew);
  }

  // Who rides along in this event, or on this way of the story.
  const guest = () => preview.passenger || ride()?.passenger;
  const ride = () => (event ? event.tuning : mission);

  // Everybody the running chapter looks for in the town. They arrive while its call still
  // waits, because no loading screen comes between the call and the search.
  const searched = () => (slot >= 0 && !event && (mission?.call || mission?.search.length) ? data.missions.chapters[mission.chapter].search?.flat() ?? [] : []);

  // The cockpit of another vehicle arrives and is drawn once behind the loading screen.
  let drawnCockpit;
  async function openDrive(isNew) {
    const { name: before } = passenger;
    let somebodyNew = false;
    const standing = searchStage.prepare(searched()).then((isNew) => (somebodyNew = isNew));
    await Promise.all([standing, tieLoad(), cabin.load(), passenger.invite(guest(), ride()?.wears)].map((arriving) => arriving.catch(console.error)));
    if (isNew || (cabin.ready && drawnCockpit !== vehicle.name) || passenger.name !== before || somebodyNew) warmUp();
    loading.reveal();
  }

  // Puts the car on a road of the town behind the menu, already moving. Every drive
  // takes the next of the routes.
  function startShowcase() {
    const { routes, startSpeed, still } = data.showcase;
    if (level !== TOWN) load(TOWN);
    setEvent();
    world.events.showStarts([]);
    const names = Object.values(routes);
    tour = createRoute(getTown(), { route: names[tours++ % names.length] }, data.events.road);
    reset(pointAt(tour, tour.start + (calm ? still.along : 0)));
    car.speed = calm ? 0 : startSpeed;
    stuckFor = 0;
    leaving = false;
    showcase.restart(car);
  }

  function showTitle(screen = 'title') {
    setMode('title');
    dressCar();
    slot = -1;
    ui.continueStory.hidden = saves.last < 0;
    menu.open(screen, { root: true });
    startShowcase();
    loading.reveal();
  }

  // On the open lot, or with a `spot` somewhere in the town.
  function showGarage({ spot, ...options } = {}) {
    setMode('garage');
    const name = spot ? TOWN : null;
    if (level !== name) load(name);
    if (spot) world.events?.showStarts([]);
    reset(spot);
    garageCamera.restart();
    garageScreen.open({ cars: garage, ...options });
    loading.reveal();
  }

  // The cars of the saved game in one of the shops.
  let visited;
  function showShop(name) {
    const index = slot;
    visited = name;
    const shop = {
      name,
      money: () => saves.slots[index].money,
      pay(price) {
        const paid = saves.pay(index, price);
        if (paid) sounds.cue('money');
        return paid;
      },
      earn(price) {
        saves.earn(index, price);
        sounds.cue('money');
      },
      onLeave: leaveShop,
    };
    // The car stands in front of the shop.
    const { at, facing } = data.shops.places[name];
    const [x, z] = at.split(' ').map(Number);
    showGarage({ cars: playerCars(), shop, spot: { x, z, heading: (facing * Math.PI) / 180 } });
  }
  function leaveShop() {
    const [x, z, degrees] = data.shops.places[visited].exit.split(' ').map(Number);
    visited = undefined;
    goTo(undefined, { x, z, heading: (degrees * Math.PI) / 180 });
  }

  let between = false; // A scene may follow right after another.

  // Shows a story scene and continues with `next`, still in the dark.
  async function film(name, next, options = {}) {
    if (mode === 'film' && !between) return;
    setMode('film');
    sounds.start();
    const { title = true } = options;
    missionTitle.hide();
    ui.skipScene.hidden = true;
    ui.fade.style.opacity = 0;
    await loading.cover(data.story.darkSeconds);
    menu.close();
    setEvent();
    loosePart.show(false);
    roofLoad.hide();
    ui.cutscene.hidden = false;
    ui.fade.style.opacity = 1;
    const end = () => {
      loading.cover(0);
      missionTitle.hide();
      ui.cutscene.hidden = true;
      world.hidePlace();
      world.holdSignal();
      world.setTrack(track, townKit);
      music.setRadio();
      between = true;
      next();
      between = false;
    };
    try {
      await Promise.all([cutscene.load(name), prepareTown()]);
      if (slot >= 0) dressPlayer();
      world.setTrack(getTown(), townKit);
      world.hidePlace(cutscene.placeOf(name));
      world.events?.showStarts([]);
      clearEffects();
      await cutscene.prepare(picture);
      drawEverything(cutscene.camera);
    } catch (error) {
      // The game goes on without its film.
      console.error(error);
      return end();
    }
    ui.skipScene.hidden = false;
    loading.uncover(0);
    Object.assign(weather, createWeather());
    cutscene.start(name, {
      ...options,
      onEnd: end,
    });
    ui.skipScene.focus();
    if (title) missionTitle.show(chapterTitle(name));
  }

  // The next part of the story: its scene the first time, then the road.
  function continueStory(index) {
    slot = index;
    const save = saves.slots[slot];
    saves.markPlayed(slot);
    mission = search = undefined; // A call that was left rings again.
    const { chapter, event: first, ending } = plan(save, data.missions);
    if (ending) return endChapter(chapter);
    const { scene, goal, meeting, then } = data.missions.chapters[chapter] ?? {};
    if (then && save.seen.includes(meeting)) return goTo(undefined, goalPlace('exit', goal)); // On from the meeting.
    // Without an event a chapter begins with a call in the town.
    if (!first || !scene || save.seen.includes(scene)) return goTo(first);
    film(scene, () => {
      saves.markSeen(slot, scene);
      play(first);
    });
  }

  // To the town through the dark.
  const goTo = (name, spot) => leaveMenu(() => prepareTown().then(() => play(name, spot), backToTitle));
  // The player may own any vehicle, so all of them have to be there.
  const prepareTown = () => Promise.all([loadTown(), openGarage()]);

  async function leaveMenu(next) {
    if (mode === 'film') return;
    setMode('film');
    await loading.cover(data.story.darkSeconds);
    next();
  }

  function startNew(index) {
    if (mode === 'film') return; // A double click makes one saved game.
    saves.create(index);
    continueStory(index);
  }

  // The game lives from the player's music, so it asks once before driving.
  let afterMusic;
  let playsWithout = false;
  function askForMusic(next) {
    if (music.connected || playsWithout) return next();
    openMusic(next);
  }
  function openMusic(next) {
    afterMusic = next;
    showMusicButton();
    menu.open('music');
  }
  function showMusicButton() {
    ui.musicGo.hidden = !afterMusic;
    ui.musicGo.textContent = t(music.connected ? 'goOn' : 'withoutMusic');
    ui.musicGo.classList.toggle('primary', music.connected);
    ui.connect.classList.toggle('primary', !music.connected);
  }
  onMusicSource = showMusicButton;

  // The car rolls out first, so nobody is still steering when the menu opens.
  let showResult;
  function finishEvent() {
    const { name, tuning } = event;
    if (run.left) roofLoad.kept = [...run.left];
    const value = measures[tuning.type](run);
    const reached = goalsReached(tuning, value);
    const before = saves.slots[slot]?.events[name] ?? { best: 0, reached: 0 };
    const money = eventPay(tuning, reached, before.reached, data.events.repeatShare);
    const chapter = chapterOf(name);
    if (slot >= 0) {
      saves.earn(slot, money);
      saves.markEvent(slot, name, value, reached);
      if (chapter && !data.missions.chapters[chapter].ending) saves.markDone(slot, chapter);
    }
    ui.resultTitle.textContent = t(!reached ? 'goalMissed' : isPerfect(run) ? 'perfect' : 'goalReached');
    drawStars(ui.resultStars, reached, tuning.goals.length);
    ui.resultLabel.textContent = t({ points: 'score', chain: 'longestChain', nearWall: 'nearWallTime' }[tuning.type]);
    ui.resultScore.textContent = formatGoal(tuning.type, value);
    ui.resultBest.textContent = formatGoal(tuning.type, Math.max(before.best, value));
    ui.resultPay.hidden = slot < 0;
    ui.resultMoney.innerHTML = `<i>${moneyIcon}</i>`;
    ui.resultMoney.append(formatNumber(money));
    finish.begin(car, event.route, place, inward(), chase.camera);
    setMode('finish');
    showResult = () => {
      if (slot >= 0 && money) sounds.cue('money');
      setMode('result');
      menu.open('result', { root: true });
    };
  }

  // Money for a chain that ended without a crash.
  function payChain({ score, crashed }) {
    const money = slot < 0 || crashed ? 0 : chainPay(score, data.events.freeDrift);
    if (!money) return;
    saves.earn(slot, money);
    hud.earn(money, saves.slots[slot].money);
    sounds.cue('money');
  }

  function pause() {
    setMode('pause');
    ui.restart.hidden = !event;
    ui.openMap.hidden = Boolean(event);
    ui.leaveEvent.hidden = !event || chapterOf(event.name) === data.tutorial.chapter; // The first drive is part of the story.
    if (slot >= 0) {
      ui.balance.innerHTML = moneyIcon;
      ui.balance.append(formatNumber(saves.slots[slot].money));
      ui.balance.hidden = false;
    }
    menu.open('pause', { root: true });
  }

  function resume() {
    menu.close();
    setMode('drive');
  }

  function restart() {
    if (mode !== 'drive' && mode !== 'pause' && mode !== 'result') return;
    // Without an event it only frees a car that is stuck.
    if (event) play(event.name);
    else play(undefined, nearestSpot(track, car));
  }

  // After an event the story may be waiting with its last scene.
  function goOn() {
    const { chapter, ending } = slot >= 0 ? plan(saves.slots[slot], data.missions) : {};
    if (ending) endChapter(chapter);
    else leaveEvent();
  }
  // Back to free driving, right where the car is.
  const leaveEvent = () => goTo(undefined, { x: car.x, z: car.z, heading: car.heading });

  function interact() {
    if (mission?.phone.ringing && !event) return mission.phone.answer();
    if (!nearby) return;
    const { name, shop } = nearby;
    if (shop) leaveMenu(() => showShop(name));
    else goTo(name);
  }

  function onMenuKey() {
    if (loading.covers && mode !== 'film') return;
    if (mode === 'film') cutscene.skip();
    else if (mode === 'finish') finish.skip();
    else if (mode === 'drive') pause();
    else menu.back();
  }

  const bigMap = createBigMap(ui, {
    menu,
    onPick(name) {
      chosen = name;
      way = undefined;
      resume();
    },
  });
  const savesScreen = createSavesScreen(ui, {
    saves,
    chapters,
    scenes,
    menu,
    onPlay: (index) => askForMusic(() => continueStory(index)),
    onNew: (index) => askForMusic(() => startNew(index)),
    onWatch: (name) => film(name, showTitle),
  });

  // The other vehicles arrive while the title is on the screen.
  const photos = createPhotos({ renderer, picture, model, world });
  let garage;
  let garageScreen;
  let opening;
  function openGarage() {
    opening ??= model.addVehicles().then(
      () => {
        garage = makeGarage();
        garageScreen = createGarageScreen(ui, { model, photos, camera: garageCamera, menu, onDrive: () => askForMusic(driveFreely) });
      },
      (error) => {
        opening = undefined; // The next try loads what is missing.
        throw error;
      },
    );
    return opening;
  }
  // Around the town with the car of the garage.
  const driveFreely = () => goTo();
  // Waits for the garage in the dark.
  const visitGarage = (options) => leaveMenu(() => openGarage().then(() => showGarage(options), backToTitle));
  function backToTitle(error) {
    console.error(error);
    showTitle();
  }

  let busy = false; // The settings wait for a new key.
  const onTheRoad = () => mode === 'drive' && !loading.covers;
  const onPress = {
    restart: () => onTheRoad() && restart(),
    interact: () => onTheRoad() && interact(),
    map: () => !busy && !loading.covers && openMap(),
    view: () => onTheRoad() && changeView(),
    sorrow: () => onTheRoad() && toggleSorrow(),
  };
  listenForInput({ isDriving: () => mode === 'drive', onMenu: onMenuKey, onPress });
  addEventListener('keydown', (event) => event.key === 'Enter' && !event.repeat && mode === 'finish' && finish.skip());
  const clicks = {
    continueStory: () => askForMusic(() => continueStory(saves.last)),
    newGame: () => (saves.firstEmpty < 0 ? savesScreen.open({ replace: true }) : askForMusic(() => startNew(saves.firstEmpty))),
    openSaves: () => savesScreen.open(),
    openGarage: () => visitGarage(),
    // With several cars in the garage the player picks one first.
    free: () => openGarage().then(() => (garage.cars.length > 1 ? visitGarage({ picking: true }) : askForMusic(driveFreely)), backToTitle),
    musicGo: () => {
      playsWithout = !music.connected;
      afterMusic();
    },
    resume,
    restart,
    again: restart,
    goOn,
    driveOn: resume,
    leaveEvent,
    openMap,
    skipScene: () => cutscene.skip(),
  };
  for (const [name, action] of Object.entries(clicks)) ui[name].addEventListener('click', action);
  for (const button of ui.menu.querySelectorAll('[data-open]')) button.addEventListener('click', () => (button.dataset.open === 'music' ? openMusic() : menu.open(button.dataset.open)));
  for (const button of ui.menu.querySelectorAll('[data-to-title]')) button.addEventListener('click', () => leaveMenu(showTitle));

  const settingsScreen = createSettingsScreen(ui);
  onLanguageChange(showMusicButton);

  // The road is rebuilt shortly after the last change made in the panel.
  let rebuild;
  const scheduleRebuild = () => {
    clearTimeout(rebuild);
    rebuild = setTimeout(() => {
      if (!level) return;
      townChanged = false;
      try {
        if (mode === 'title') {
          level = undefined;
          startShowcase();
        } else {
          load(level);
          setEvent(event?.name);
          reset(event ? pointAt(event.route, event.route.start) : level === TOWN ? nearestSpot(track, car) : undefined);
        }
      } catch (error) {
        console.error(error); // A half-typed path keeps the current road.
      }
    }, REBUILD_DELAY);
  };
  let townChanged = false;
  for (const file of ['map', 'roadside']) {
    onDataChange(file, () => {
      townChanged = true;
      town = findWay = undefined;
      scheduleRebuild();
    });
  }
  // The light of the lamps is worked out with the town, everything else of a region at once.
  const lampColors = () => Object.values(data.regions.looks).map(({ lamp }) => lamp).join();
  let lamps = lampColors();
  onDataChange('regions', () => {
    if (lamps === lampColors()) return;
    lamps = lampColors();
    townChanged = true;
    town = findWay = undefined;
    scheduleRebuild();
  });
  for (const file of ['events', 'shops', 'missions']) onDataChange(file, () => level === TOWN && showStarts());

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    chase.camera.aspect = showcase.camera.aspect = finish.camera.aspect = garageCamera.camera.aspect = innerWidth / innerHeight;
    cutscene.resize(innerWidth / innerHeight);
  }
  addEventListener('resize', resize);
  resize();

  // From the car to the middle of the route, and whether a thing has room on the road.
  function inward() {
    if (!event) return { x: 0, z: 0 };
    const { x, z } = pointAt(event.route, place.along);
    const away = Math.hypot(x - car.x, z - car.z) || 1;
    return { x: (x - car.x) / away, z: (z - car.z) / away };
  }
  const onRoad = (x, z) => level !== TOWN || track.distance(x, z) < -data.load.fall.clear;

  function moveCar(input, dt) {
    const before = { x: car.x, z: car.z };
    updateCar(car, input, vehicle.driving, dt);
    car.impact = 0;
    let touching;
    if (level === TOWN) {
      const { wall } = data.driving;
      const hit = world.meetTraffic(car, vehicle.body);
      const { impact, gap, contact } = keepInTown(car, before, event?.town ?? track, wall, vehicle.body, event ? wall.straightenInEvents : wall.straightenInTown);
      car.impact = Math.max(impact, hit.impact);
      touching = hit.impact > impact ? hit.contact : contact;
      const route = routeNow();
      place = { ...(route && locate(route, car.x, car.z, place)), gap };
    }
    settle(car, vehicle.body, dt);
    if (loosePart.update(car, dt)) sounds.cue('doors', 0.5);
    if (roofLoad.update(car, run.left, inward(), onRoad, dt)) sounds.cue('doors');
    tyres.update(car, input, weather.wet, dt);
    const hits = world.trafficHits();
    for (const { x, z, speed } of hits) {
      const near = 1 - Math.hypot(x - car.x, z - car.z) / data.traffic.crash.metres;
      if (near > 0) sounds.cue('crash', speed * near);
    }
    crashes.update(car, touching, hits, weather.wet, dt);
    model.update(car, input, dt);
    exhaust.update(car, dt);
    if (model.backfired) sounds.cue('backfire');
  }

  function driveTraffic(dt) {
    world.driveTraffic({ ...vehicle.body, x: car.x, z: car.z, heading: car.heading }, dt);
    for (const { x, z } of world.honking()) sounds.cue('horn', clamp(1 - Math.hypot(x - car.x, z - car.z) / data.traffic.horn.metres, 0, 1));
  }

  function drive(input, dt, pace) {
    driveTraffic(dt);
    moveCar(input, dt);
    if (!run.finished) {
      const { lastChain } = run;
      const limits = event ? { chainStartsBy: event.route.start + data.events.chainStartsBy, finish: event.route.finish } : {};
      if (isLoaded() !== roofLoad.shown) tieLoad(); // The developer panel asked for it.
      if (run.left) limits.hit = data.load.hit;
      updateRun(run, { scoreRate: car.scoreRate, along: place.along, impact: car.impact, gap: place.gap }, limits, data.scoring, dt);
      if (run.finished) finishEvent();
      else if (!event && run.lastChain !== lastChain) payChain(run.lastChain);
    }
    tutorial?.update({ car, track: event.route, place, run }, data.tutorial, dt);
    // The key picks up the phone first, and during a call or against the clock nothing else begins.
    nearby = event || isTalking() || mission?.time ? undefined : starts.find((start) => start.type !== 'goal' && start.type !== 'search' && Math.hypot(start.x - car.x, start.z - car.z) < data.events.startNear);
    const save = saves.slots[slot];
    hints.update(tutorial ?? freeHint(save));
    eventCard.update(nearby, save?.events[nearby?.name], Boolean(save));
    const goal = event && describeGoal();
    hud.update(car, run, { goal, throttle: input.throttle, countdown: event ? undefined : mission?.countdown }, dt, dt / pace);
    minimap.update(car, place, event ? undefined : search?.sign);
    if (mode === 'drive') {
      updateMission(dt / pace, dt);
      updateGuide(dt / pace);
      if (guest() !== passenger.name) passenger.invite(guest(), ride()?.wears).catch(console.error);
      const way = event ? { event: event.name, driven: place.along - event.route.start, left: event.route.finish - place.along } : wayInTime();
      const now = { hit: car.impact > data.scoring.hardHitSpeed, step: run.nearness, speed: car.speed, brake: input.brake > 0, chain: run.chained ? run.chainTime : 0, ...way };
      if (!isTalking()) passenger.listen(now, dt / pace);
      if (event) caller.listen({ ...now, reached: goal.reached, goals: goal.goals.length }, dt / pace);
    }
    sounds.update({ car, input, weather, dt, pace, scraping: place?.gap === 0 });
  }

  // How far the car has come against the clock, and how far away the goal still is.
  function wayInTime() {
    if (!mission?.countdown) return undefined;
    const { x, z } = goalPlace();
    return { driven: mission.countdown.driven, left: Math.hypot(x - car.x, z - car.z) };
  }

  function describeGoal() {
    const { type, goals, caller: bets } = event.tuning;
    const value = measures[type](run);
    return { type, goals, value, reached: goalsReached(event.tuning, value), guess: data.callers[bets]?.guess };
  }

  // The car behind the menu starts over in the dark at the end of the road.
  let stuckFor = 0;
  let leaving = false;
  function driveShowcase(dt) {
    if (!calm) moveCar(autopilot(car, tour, place, data.driving, data.showcase.driver), dt);
    stuckFor = car.speed < 4 ? stuckFor + dt : 0;
    if (!calm && !leaving && (place.along >= tour.finish || stuckFor > data.showcase.stuckSeconds)) {
      leaving = true;
      curtain(0, 1).then(() => {
        if (mode !== 'title') return;
        startShowcase();
        curtain(1, 0);
      });
    }
    showcase.update(car, tour, place, dt);
  }

  // What the car and the wet road mirror.
  function drawAround(camera, weather, car, all) {
    world.renderSurroundings(car, [...model.shapes, ...loosePart.shapes, ...roofLoad.shapes, ...cutscene.nearCar, model.neon, rain.mesh, ...tyres.clouds, ...crashes.shapes, ...exhaust.clouds], all);
    world.renderReflection(camera, weather, [tyres.groundMarks, model.neon, rain.mesh], car);
  }

  // Draws everything once, hidden parts included. Otherwise the first rain, nitro
  // or look at the cockpit stalls the game while the graphics card prepares it.
  function drawEverything(camera, withCockpit = false) {
    const hidden = [];
    const culled = []; // Parts behind the camera are drawn as well.
    if (withCockpit) cabin.update(car, idleInput, weather, 0);
    driver.update(car, idleInput, true, 0); // Now the cockpit is seen from outside.
    passenger.update(car, { shown: true }, 0);
    for (const scene of withCockpit ? [world.scene, cabin.scene] : [world.scene]) {
      scene.traverse((object) => {
        if (object.frustumCulled) culled.push(object);
        object.frustumCulled = false;
        if (!object.visible) hidden.push(object);
        object.visible = true;
      });
    }
    drawAround(camera, { wet: 1 }, car, true);
    picture.draw(world.scene, camera, {
      scenery: world.scenery(weather, track?.terrain),
      blur: { ...speedBlur.update(car, camera, chase.focus, 0), amount: 1 },
      mover: model.root,
      focusOn: focusAt(camera, chase.focus, 'drive'),
      inside: withCockpit
        ? (road) => {
            cabin.update(car, idleInput, weather, 0);
            passenger.update(car, { inside: true }, 0);
            cabin.render(camera, road);
          }
        : undefined,
    });
    hidden.forEach((object) => (object.visible = false));
    culled.forEach((object) => (object.frustumCulled = true));
  }

  // The picture is focused on a place of the world. `lens` is one of those in effects.json.
  const focusAt = (camera, place, lens, more = 1) => (settings.graphics.speedBlur ? { metres: camera.position.distanceTo(place), lens, more } : undefined);

  function warmUp() {
    chase.update(car, 0);
    drawEverything(chase.camera, cabin.ready);
    if (cabin.ready) drawnCockpit = vehicle.name;
  }

  // Before the menu opens: how good the picture can be on this computer.
  async function chooseQuality() {
    if (!settings.isAuto) return;
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    chase.update(car, 0);
    const start = performance.now();
    let seconds = Infinity; // The shortest frame counts. Whatever else goes on only makes them longer.
    let level;
    for (let i = 0; i < MEASURE_FRAMES || (level !== Object.keys(data.graphics)[0] && performance.now() - start < MEASURE_SECONDS * 1000); i++) {
      const from = performance.now();
      world.update(car, chase.camera, weather, 0);
      drawAround(chase.camera, weather, car);
      picture.draw(world.scene, chase.camera, { scenery: world.scenery(weather, track?.terrain) });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // Waits for the graphics card.
      seconds = Math.min(seconds, (performance.now() - from) / 1000);
      level = chooseLevel(settings.autoLevel, seconds, data.autoQuality);
    }
    if (level === settings.autoLevel) return;
    settings.autoLevel = level;
    await picture.compile(world.scene, chase.camera);
    warmUp();
  }

  // One frame of a story scene, drawn by the game's own world.
  function showFilm(dt) {
    cutscene.update(dt);
    if (!cutscene.playing) return;
    const { camera, car, input } = cutscene;
    const listening = !document.hidden;
    world.setTraffic(false);
    model.update(car, input, dt);
    passenger.leave();
    driver.update(car, input, cutscene.driverSeen, dt);
    updateWeather(weather, cutscene.weather.mood, data.atmosphere, dt);
    music.setDrift(listening ? cutscene.music.slow : 0);
    music.setRadio(listening ? cutscene.music : undefined);
    sounds.setActive(listening);
    sounds.update({ car, input, weather, dt, pace: 1, scraping: false, engineOn: cutscene.engineOn, seaside: cutscene.seaside, hum: cutscene.hum });
    world.strike(dark, camera);
    world.update(car, camera, weather, dt);
    rain.update(camera, weather.rain, dt, cutscene.rainGap);
    model.wet(weather, dt);
    drawAround(camera, weather, car);
    // No mist in rooms.
    picture.draw(world.scene, camera, { scenery: cutscene.rainGap ? undefined : world.scenery(weather, getTown().terrain), focusOn: focusAt(camera, cutscene.focus, 'story'), dt });
  }

  let held = false; // A shot frozen from the browser console.
  let fixedView; // A view held from there.
  const carSpot = new THREE.Vector3();
  const followDrift = createDriftFollower();
  let sorrow = settings.sorrow ? 1 : 0; // The share of it that is felt. It fades when it is switched.
  const padSteps = createPadSteps();
  let previous = performance.now();
  load(null);
  reset();
  // The menu opens once the town is there. The garage and the cockpit may still arrive
  // later, should their files fail now.
  let ready = false;
  Promise.all([loadTown(), openGarage().catch(console.error), cabin.load().catch(console.error)])
    .then(async () => {
      showTitle();
      await picture.compile(world.scene, chase.camera);
      warmUp();
      await chooseQuality();
      ready = true;
      townKit.life = await loadLife();
      await world.addLife(townKit.life, () => picture.compile(world.scene, chase.camera));
    })
    .catch(giveUp);
  const tuner = createTuner(() => data.autoQuality);
  onSettingsChange(() => {
    if (wasAuto !== settings.isAuto) tuner.reset();
    wasAuto = settings.isAuto;
    settings.scale = tuner.scale;
  });
  let wasAuto = settings.isAuto;
  let needsLess = false;
  // The next lower level makes the game stop for a moment, so it waits for a menu or the
  // next loading screen, unless the game is hardly playable.
  function tune(seconds, work) {
    if (!settings.isAuto || document.hidden) return;
    if (!loading.covers && tuner.frame(seconds, work)) needsLess = true;
    settings.scale = tuner.scale;
    const isUnplayable = seconds > 2.2 / data.autoQuality.framesPerSecond;
    if (!needsLess || (mode === 'drive' && !loading.covers && !isUnplayable)) return;
    needsLess = false;
    if (settings.lowerLevel()) tuner.reset();
  }
  renderer.setAnimationLoop((now) => {
    const passed = now - previous;
    const started = performance.now();
    showFrame(now);
    if (ready) tune(passed / 1000, (performance.now() - started) / 1000);
  });
  function showFrame(now) {
    const passed = Math.max(0, now - previous);
    previous = now;
    if (!ready) return;
    loading.tick(passed);
    const realDt = Math.min(MAX_FRAME, passed / 1000);
    const pad = currentPad();
    const steps = padSteps(pad, realDt);
    busy = settingsScreen.listen(pad);
    if (!busy) menu.steer(steps);
    const driverInput = readInput({ onMenu: () => !busy && onMenuKey(), onPress }, realDt);
    if (mode === 'film') {
      model.cutAway(false);
      if (steps.accept) cutscene.skip();
      if (cutscene.playing) showFilm(held ? 0 : realDt);
      return;
    }
    // A late frame in a hidden tab must not switch the sound back on.
    const driving = (mode === 'drive' || mode === 'finish' || mode === 'result') && !document.hidden && !loading.covers;
    const sliding = driving || mode === 'title';
    sorrow = clamp(sorrow + ((settings.sorrow ? 1 : -1) * realDt) / data.effects.sorrow.turnSeconds, 0, 1);
    // One level slows the song and the game, so they always move together.
    const drift = followDrift(sliding ? car.scoreRate : 0, data.audio.response, realDt) * sorrow;
    const dt = realDt * mix(1, data.driving.slowMotion.drifting, sliding ? drift : 0);
    // The menu and hidden tabs play the song as it is.
    music.setDrift(driving ? drift : 0);
    // After the finish the car brakes to a stop by itself, but never into reverse.
    const parked = () => (finish.active ? finish.input(car, event.route, place, vehicle.driving) : car.speed > 0.5 ? parkedInput : idleInput);
    const input = (mode === 'drive' || mode === 'pause') && !mission?.countdown?.isOver ? driverInput : parked();
    world.setTraffic(isDriving() && !event); // Drift events and story scenes have the road for themselves.
    if (driving && dt > 0) drive(input, dt, dt / realDt);
    if (mode === 'finish' && steps.accept) finish.skip();
    if (mode === 'finish' && finish.over) showResult();
    if (mode === 'title') dt > 0 && driveShowcase(dt);
    else if (mode === 'garage') {
      const stick = pad?.axes[data.controls.gamepad.lookAxis] ?? 0;
      if (Math.abs(stick) > data.controls.gamepad.deadzone) garageCamera.turn(stick * data.garage.camera.stickRate * realDt);
      garageCamera.update(realDt, car);
      model.update(car, idleInput, dt);
      if (visited) sounds.update({ car, input: idleInput, weather, dt, pace: 1, scraping: false, engineOn: 0 });
      photos.work();
    } else if (finish.active) finish.update(car, track.distance, driving ? realDt : 0);
    else {
      chase.use(wantedView(), car);
      chase.update(car, dt, mode === 'drive' ? passenger.glance : 0);
    }
    const inside = isInside() && !fixedView;
    model.cutAway(inside);
    if (inside) driver.leave();
    else driver.update(car, input, mode !== 'garage', dt);
    if (fixedView) {
      chase.camera.position.set(...fixedView.slice(0, 3));
      chase.camera.lookAt(...fixedView.slice(3));
    }
    sounds.setActive(driving || Boolean(visited));
    const { camera } = { title: showcase, garage: garageCamera }[mode] ?? (finish.active ? finish : chase);
    if (mode === 'garage') Object.assign(weather, { storm: data.garage.storm, rain: 0, wet: data.garage.wet });
    else updateWeather(weather, preview.mood ?? Math.max(car.intensity * sorrow, calmestMood()), data.atmosphere, dt);
    // Only on the road. Players who ask for less motion just hear it.
    const strike = driving ? lightning.update(weather.storm, data.sky.lightning, dt) : dark;
    if (driving && strike.thunder) sounds.cue('thunder', data.sky.lightning.thunder);
    world.strike(calm ? dark : strike, camera);
    world.update(car, camera, weather, dt);
    rain.update(camera, weather.rain, dt, inside && !cabin.open ? data.cockpit.rain.gap : 0);
    model.wet(weather, dt);
    drawAround(camera, weather, car);
    if (!isDriving()) passenger.leave();
    if (inside) cabin.update(car, mode === 'drive' ? driverInput : idleInput, weather, mode === 'pause' ? 0 : dt);
    if (isDriving()) searchStage.update(car, event ? [] : mission?.search ?? [], search?.talk, mode === 'pause' ? 0 : dt);
    if (isDriving()) passenger.update(car, { inside, shown: true }, mode === 'pause' ? 0 : dt);
    const isBlurred = !calm && settings.graphics.speedBlur && isDriving();
    const watched = finish.active ? finish.focus : carSpot.set(car.x, car.y + 0.7, car.z);
    picture.draw(world.scene, camera, {
      scenery: world.scenery(weather, track?.terrain),
      mover: isBlurred ? model.root : undefined,
      focusOn: focusAt(camera, watched, isDriving() && !finish.active ? 'drive' : 'show', 1 + (isDriving() ? car.intensity * data.effects.focus.drift : 0)),
      blur: isBlurred ? speedBlur.update(car, camera, (finish.active ? finish : chase).focus, dt) : undefined,
      inside: inside ? (road) => cabin.render(camera, road) : undefined,
      sorrow: isDriving() ? preview.mood ?? car.intensity * sorrow : 0,
      dt: realDt,
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    music.setDrift(0);
    music.setRadio();
    sounds.setActive(false);
  });

  if (import.meta.env.DEV) {
    // For trying things from the browser console, never part of the public build.
    window.efcar = {
      car,
      preview,
      lightning,
      renderer,
      scene: world.scene,
      traffic: world.traffic,
      camera: chase.camera,
      settings,
      cutscene,
      // Freezes a story scene `seconds` into a shot, for looking at it closely.
      holdShot(name, seconds, scene = Object.keys(scenes)[0]) {
        const step = 1 / 30;
        cutscene.start(scene, { from: name, onEnd() {} });
        for (let time = 0; time < seconds; time += step) {
          cutscene.update(step);
          updateWeather(weather, cutscene.weather.mood, data.atmosphere, step);
        }
        held = true;
      },
      saves,
      get garage() {
        return garage;
      },
      vehicle,
      model,
      cabin,
      passenger,
      state: () => ({ mode, slot, level, track, place, run, tutorial, event, starts, nearby, mission, search, way }),
      play,
      film: (name) => film(name, showTitle),
      loosePart,
      roofLoad,
      loadTown,
      snap: () => chase.snap(car),
      // Holds the view at six numbers, eye and target, or lets go of it.
      fixCamera: (at) => (fixedView = at),
      // Puts the car somewhere along the running event.
      goTo(along) {
        const { x, z, heading } = pointAt(event?.route ?? track, along);
        Object.assign(car, { x, z, heading, travel: heading });
        place = locate(event?.route ?? track, x, z, { along });
        chase.snap(car);
      },
    };
    const readLines = () => [
      `${(car.speed * 3.6).toFixed(0)} km/h`,
      `Angle ${((driftAngle(car) * 180) / Math.PI).toFixed(0)}°`,
      `Score rate ${(car.scoreRate * 100).toFixed(0)}%`,
      `Music ${(music.drift * 100).toFixed(0)}%`,
      `Mood ${(car.intensity * 100).toFixed(0)}%`,
      `Picture ${settings.quality === 'auto' ? `auto, ${settings.autoLevel}` : settings.quality}, ${(settings.resolution * 100).toFixed(0)}% of the pixels`,
      `Music delay ${music.delaySeconds.toFixed(1)} s`,
    ];
    const choices = Object.fromEntries(Object.entries(model.choices(STORY_VEHICLE)).map(([slot, names]) => [`car.parts.${slot}`, names]));
    choices['car.pattern'] = Object.keys(data.garage.patterns);
    for (const name of Object.keys(data.events.list)) choices[`events.list.${name}.type`] = Object.keys(measures);
    for (const name of Object.keys(data.map.roads)) choices[`map.roads.${name}.region`] = Object.keys(data.map.regions);
    for (const name of Object.keys(data.interiors)) choices[`interiors.${name}.dials.cluster`] = CLUSTERS;
    import('./dev/panel.js').then(({ createPanel }) => createPanel({ renderer, preview, readLines, choices, showShot: (scene, from, repeat) => film(scene, showTitle, { from, repeat, title: false }) }));
  }
}

start().catch(giveUp);
function giveUp(error) {
  console.error(error);
  loading.uncover(0);
  ui.menu.hidden = false;
  ui.menu.querySelector('.items').hidden = true;
  ui.graphicsError.textContent = t(problem);
}
