# Efcar

Browser drift game. The longer you drift, the slower and more reverberant the player's own music gets.

The music comes from another browser tab (desktop Chrome or Edge) or a local file. The original tab is silenced while the game plays the processed sound.

## Run

`npm install`, `npm start`, then open http://localhost:5173. `npm test` runs the checks, `npm run build` creates the public version in `dist`.

Every push to `main` builds the game and publishes it at https://koronerap.github.io/EfcarWeb/ (`.github/workflows/pages.yml`).

## Tuning

Press F2 while running `npm start` to open the developer panel. It edits the files in `src/data` and is not part of the public build. Interface text is in `src/locales`.

The default keys are in `src/data/controls.json`. What a player changes in the settings stays in their browser and wins over these files.

## Picture

`src/picture` turns the scene into what is on the screen: ambient occlusion, mist, speed blur, the cockpit, bloom and at last the film with the ACES curve. While drifting it loses its colours and gets grain. `src/data/effects.json`, the Effects tab of the F2 panel, holds how strong everything is, and Preview mood on that tab shows it without drifting:

- `occlusion` darkens corners and the ground under things within `radius` metres.
- `shadow` are the shadows of the moon, up to `range` metres away.
- `rim` is the light on the edges of cars, people and the town.
- `mist` is the fog that lamps, headlights and the moon shine through. It lies up to about `height` metres above the ground. The haze in the distance is `fog` in `src/data/world.json`.
- `bloom` lets everything brighter than `threshold` glow.
- `caustics` is the net of light on shallow water and on the quay, up to `reach` metres from the shore.
- `sorrow` takes the colours away between `startsAt` and `fullAt` of the drift mood. Players switch the whole sorrow mode with F, LB or in the display settings: without it drifting neither slows the music and the game nor brings rain and the grey picture. `on` is what new players start with, and it fades within `turnSeconds`. The weather of a chapter and the story scenes stay as they are.
- `headlightShadow` belongs to the two headlights, which draw their shadows in turns.
- `surroundings` is what paint, glass and metal mirror: a cube of six pictures around the car, redrawn one side per frame with everything within `range` metres.
- `beads` are the rain drops standing on the car. The water its tyres throw up is `spray` in `src/data/atmosphere.json`.

`src/data/particles.json`, the Particles tab, holds what flies around the car: `sparks`, `chips` and `dust` when it meets a wall, the breath of the `exhaust` and the `backfire` between two gears. Tyre smoke is `smoke` in `src/data/world.json`, and `skid` there says when the wheels spin or lock.

The steering wheel is `steeringWheel` in `src/data/car.json`: how far it turns to each side, how fast, and how little of that is used on a fast road. `wheel` in `src/data/cockpit.json` says how far the hands follow it before they take the rim again. While the car slides the right hand stays on the handbrake, and `wheel.alone` says when the left one pushes the rim with its open palm, throws the wheel and catches it. Neither changes how the car drives.

`src/data/surfaces.json` holds what the roads, walls and windows show up close: cracks, mended spots and covers in the asphalt, bricks, falling plaster and the marks of rain, and the rooms behind the windows. All of it is drawn by the materials in `src/game/ground.js` and `src/town/facades.js` without a single triangle, and fades out beyond `range` metres.

In `src/data/driving.json` a slide starts above `drift.minSpeed` and lives on down to `drift.endSpeed`, so a car that slows down in a bend keeps sliding through it. Only the part above `minSpeed` earns points. Nitro in a slide pushes the car into the bend: `nitro.driftTurn` says how much, and `nitro.driftPush` how much of its push still makes the car faster.

`src/data/sky.json` holds the moon, the stars, the clouds and the lightning. It strikes only while driving, once the storm passes `startsAt`, and `leastSeconds` keeps the strikes apart. Players who ask their system for less motion hear the thunder without the flash.

The cockpit of the vehicle is also what one sees through its windows, with Efe at the wheel. `windows.opacity` in `src/data/car.json` says how dark the glass is. The painted shell goes on under the windows, so `src/game/open-cabin.js` takes that lid off when a vehicle is loaded. It also shortens the pillars between the windows, which go through the whole cabin like walls.

`src/data/graphics.json` says what each quality level of the settings can afford. `occlusion` and `mist` are samples per pixel, `surroundings` sides of the cube per frame and `headlightShadows` the size of their pictures. 0 turns each of them off. Without `townShadows` only the car and people throw shadows. `resolution` is the share of the pixels that are drawn; the last step of the picture sharpens them to the size of the screen by `sharpness` in `effects.json`.

Players who choose no quality get an automatic one. `src/game/auto-quality.js` measures a few frames before the menu opens and picks a level by the `cost` in `src/data/autoQuality.json`. While playing it draws fewer pixels when frames come too late, down to `smallest`, and takes the next lower level after that.

Materials work with light, not with screen colours. Sky and fog are the exception: their data has the colour seen on the screen, and `src/picture/tone.js` finds the light for it.

The street lamps and shop lights of `lights` in `src/data/map.json` are worked out once, while the town is built. `src/town/light-map.js` keeps how much light falls on every spot and where it comes from, and `src/town/lamp-shadows.js` lets houses and trees stand in its way. `lamps` sets their `strength`, how dark the shadows are (`shade`) and how much light the faces turned away still get (`bounce`). `lampShine` and `lampRoughness` in `src/data/surfaces.json` are for the glitter on the asphalt.

Every region has a light of its own in `src/data/regions.json`, the Regions tab: sky and haze, the colour of its street lamps, a tint for the dark and one for the bright parts of the picture, and how colourful it is. Around a border they mix within `blend` metres. `eye` in `src/data/effects.json` lets the picture get used to the dark and to bright places, never by more than `least` and `most`.

Wood, roof tiles, stone, cloth, bark, paving and kerb stones are drawn by the code in `src/town/stuffs.js`, without pictures to load. Sizes and strengths are in `src/data/surfaces.json`. The leaves of trees, bushes and hedges come from `leaves` in `scripts/blender/town_kit.py`. Far trees keep only the share of them that `simple.leaves` in `src/data/map.json` tells.

`src/data/street.json` brings the streets to life. `cars` are parked on the pavement, `people.at` are people in one of `people.groups`, and `signs` are neon signs, fences with posters, cables and strings of lamps. Every entry is `x y z degrees`, for cars and people followed by a colour such as `#8f2f2a`, for fences and cables by how far they are stretched. The people are the extras of the story. `src/town/people.js` records their walk and gestures once, and `src/town/crowd.js` plays the recordings for everybody. `people.walkers` stroll along the pavements. `crowded` tells how many there are on 100 metres in a region or on one road, and at most `mostSeen` people are drawn at once. They keep `fromKerb` metres from the road, and `stepAround` lists what they walk around with its radius, or half its width and depth (`src/town/walkers.js`). Cars and people load after the menu is there. `tests/street.test.js` finds what stands on the road or in something else. The signs are `art/street.blend`, made by `build_street.py`, which adds the models the file lacks, and exported with `export_models.py -- street`.

`src/data/traffic.json`, the Traffic tab, sends other cars over the closed `routes`, written like the routes of drift events. Every route is driven both ways. How many of each kind there are is in `vehicles`, and `around` tells how many of them drive near the player in each region. They keep right, stop at red lights, give way where their paths meet and drive around what stands on the road (`passing`). They sound the `horn` behind a player who blocks them. Cars slide when they are hit (`crash`), by the player or by each other, and then steer back to their lane, in reverse if they have to (`steering`, `astray`). Cars nobody sees come back near the player. Drift events and story scenes have the road for themselves. The rules are in `src/town/traffic.js` and tested without graphics, the drawing is in `src/town/traffic-stage.js`.

The camera has a shutter and a lens. `motion` in `src/data/effects.json` tells how long the shutter stays open, and the car itself never smears. `focus` has one lens for driving, one for the menu, the garage and the finish, and one for the story: `from` and `to` are the metres where the picture starts to get soft and where it is softest, a fixed part and a share of the distance to what the camera looks at. Both effects follow `speedBlur` in `src/data/graphics.json`. How far the camera comes down in a drift is `drift` in `src/data/camera.json`, and the tyre smoke is `smoke` in `src/data/world.json`.

Signs and awnings throw their own colour on the pavement. `signs` in `map.json` lists the colours that count as signs and how strongly each shines, and the place comes from the model (`src/town/sign-lights.js`). `thrown` in `lamps` is the light that comes back from lit ground, up to about `thrownFar` metres away, and `skyShade` how much darker it gets between houses that hide the sky (`src/town/soft-light.js`).

The road is a little damp all night: `damp` in `src/data/atmosphere.json` says how much, how far it draws the reflections out (`stretch`) and how strong they are. Puddles only come with the rain. `onRoad` of `headlight` in `src/data/car.json` is how clearly the headlights show on the asphalt.

## Characters

Open http://localhost:5173/characters.html while running `npm start` to try the story characters, alone or in the hospital. Colours, expressions and poses are on the Characters tab of the F2 panel.

The shapes live in `art/*.blend`. Edit them in Blender, save, then update the game:

`blender --background --python scripts/blender/export_models.py`

Keep the object, bone, material and shape key names, because the game finds the parts by name. `build_character.py` only makes the first version of a new character and refuses to replace an existing file.

A tear in a shirt or a bandage is an extra, an object of its own made by `extras.py`. `build_character.py -- ferdi --add` adds the extras a file lacks and leaves the rest alone. `extras` in `src/data/characters.json` names them, and they stay hidden until a shot lists them in `wears`. With `model` a character uses the model of another one in its own colours.

## Car

The car is `art/car.blend`, exported like the characters. Every object is called `<slot>_<variant>`, for example `hood_stock` and `hood_vented`. To add a part, model it in place on the car, give it the name of its slot and a new variant, then export. It appears in the lists on the Car tab of the F2 panel by itself. `parts` in `src/data/car.json` holds the parts the car wears.

- Materials take their colours from `colors` in `src/data/car.json`, so use the existing material names or add a colour.
- `wheels` and `brakes` sit at the origin with their outside towards the car's left. The game places them on all four corners.
- Every headlight and tail light throws its own light. The game finds their places from the materials `headlight` and `taillight` in `headlights_stock` and `taillights_stock`, so model the left and right lamp of a vehicle as mirror images.
- An exhaust needs an empty called `flame...` as a child at the end of every pipe. Its size is the size of the flame.

`scripts/blender/add_car_parts.py` made many of the parts. It only adds what is missing and leaves the rest of the file alone. `-- --again hood_scoop` makes one part anew and replaces manual work on that part.

A new variant also needs a name in the locale files (`variantVented` for `vented`). Its picture in the garage is taken from the model by itself.

`build_car.py` made the first version and refuses to replace the file without `--replace`.

In `src/data/car.json`, `bodyRoll` and `bodyPitch` are the degrees the body leans at the most the tyres can hold. It never moves further than `travel` metres of the `suspension`, plus or minus the height of the car.

## Loading screen

`src/loading-screen.js` covers every change of scene. Behind it the game loads files and draws everything once, hidden parts included, because the first drawing of anything stalls the picture. It opens after `steadyFrames` smooth frames in a row, and after `atMostFrames` on a slow computer. The values are under `loading` in `src/data/hud.json`.

## Vehicles

The coupe above is the car of the story. Every other vehicle is a file of its own, such as `art/sedan.blend` or `art/micro.blend`, with the same part names. They hold no wheels, brakes or exhausts, because every vehicle uses those of the coupe.

`src/data/vehicles.json` describes each vehicle and has its own tab on the F2 panel:

- `driving` holds factors on `driving.json` and `sound` factors on the engine in `sounds.json`. The coupe is 1 everywhere, so those two files describe the coupe. `cylinders` can be 4, 6 or 8.
- `body` tells where the wheels are, how big the car is for the walls and how far the exhaust moves back. Change it together with the model.
- `lift` in `body` raises the car on its wheels, as for the pickup.
- `colors` are the first colours of a new car and `parts` what it wears from the factory.
- `driver` puts Efe into a car without a roof.

A new vehicle needs a model with these parts, an entry in that file and a name in the locale files (`vehicleSedan` for `sedan`). `build_vehicles.py -- sedan` made the first versions and refuses to replace a file without `--replace`. The exporter compresses the vehicles.

## Garage

The garage in the main menu keeps the player's own cars, apart from the saved games. They are used in free driving. A saved game has its own cars, see Shops. The colours, finishes and patterns on offer, the limits of the stance, the camera places and the light are in `src/data/garage.json`.

A finish holds the material settings of the paint. `coat` is how much clear lacquer lies over it and `flakes` how strongly the grains below it glitter from near. How the lacquer mirrors the street, and the lamps that run over it, is `coat` in `src/data/effects.json`. The front and the rear wheels have a camber each.

A pattern paints a `band`, and a `second` one if it has it, measured in metres along `way` (left, up, front). `mirror` repeats it on the other side and `soft` blurs its edges. Its name in the locale files starts with `pattern`.

## Town

The driver chooses between the `views` of `src/data/camera.json`, the Camera tab of the F2 panel. A view with a `distance` follows the car, the others ride on it. Their place is counted from the foot of the windscreen, which every vehicle has as `body.windscreen` in `src/data/vehicles.json`.

Every vehicle has a cockpit of its own for the driver's view, `art/cockpit_<vehicle>.blend`. Pillars, roof and windows follow the body of the vehicle. The place of the eyes, the kind of dials and the colours are in `src/data/interiors.json`, the Interiors tab. What all cockpits share is in `src/data/cockpit.json`, the Cockpit tab: how far the wheel turns, how long a shift takes, the light and the rain on the glass. The hands are `art/hands.blend`. The code in `src/cabin` closes their fingers around whatever they hold.

Somebody can ride along on the seat beside the driver. `src/data/passengers.json`, the Passengers tab, says what they hold, where they sit in each vehicle, how far they sway, and what they say when the car slides near the wall, far from it or into it. `drivenWithin` and `leftWithin` keep a line to the first or last metres of an event, and `during` lists texts for one event only. A rule with `parts` is a story told bit by bit: each part is due `at` that many seconds of an unbroken drift, and after a break the story goes on where it stopped. `broke` is what they say about such a break, and `drifted` what they say after any drift of that many seconds. An event gets a passenger with `"passenger": "ferdi"` in `events.json`, and `wears` lists the extras to be seen on them. The Passengers tab can also put one into any drive. A passenger with `"backward": true` kneels on the seat and looks out of the rear window; `backward` holds the seat, the turn, the places of the hands and the shift in single vehicles. `person` names the character when the same one rides along in more than one way.

With `"caller": "klod"` somebody is on the phone during an event instead. `src/data/callers.json`, the Callers tab, holds the lines in the same way. `passed` rules speak when a goal is reached, `brake` ones while the driver brakes. `guess` is the text beside the next goal, which makes the three goals of the event the guesses of the caller.

The cockpits were built once by `scripts/blender/build_cockpits.py` and are changed by hand from then on. Save, then export only this file:

`blender --background --python scripts/blender/export_models.py -- cockpit_coupe`

The speedometer and the nitro gauge around it are in `src/data/hud.json`, the Hud tab. `refillSeconds` in `src/data/driving.json` says how long an empty nitro tank takes to fill by itself.

Free driving happens in the town by the sea. `src/data/map.json`, the Map tab of the F2 panel, holds the roads as points (`x z`), the open lots, the coast, colours, lights and which windows are lit. The asphalt, kerbs, pavements, walls and both maps follow from it by themselves. The heights are there as well: `terrain.spots` are `x z height`, and a smooth surface runs through them. `terrain.halls` are buildings with an open floor, whose ground is as high as the lot in front of them. Roads and lots lie on it level from side to side (`src/town/terrain.js`). Everything in Blender stands on flat ground and the game lifts it onto the terrain, so a changed height needs no new export. Roads with `canyon` are cut into the mountain, with rock on the upper side and a drop on the lower one (`terrain.canyon`). Every road belongs to one of the `regions`, whose names are written on the big map at the given spot (`regionCoast` in the locale files).

Buildings, trees and street furniture are `art/coast.blend`. They were placed once by a script and are moved by hand from then on. Copies share their mesh, so a change to one bench changes all of them. Use Alt+D for another copy. Save, then export only this file:

`blender --background --python scripts/blender/export_models.py -- coast`

The game reads the name of the mesh, not of the object. A light in `map.json` belongs to the model of the same name. So do the red lamps that go on and off (`beacons`), the smoke over the chimneys (`chimneys`), both as `x y z` on the model, and the houses whose windows are always lit (`alwaysOpen`). `npm test` finds things that stand on the road after either file was changed.

`build_coast.py` made the first version from the models in `town_kit.py` and refuses to replace the file without `--replace`. `-- --models bench lamp` makes only these models anew and keeps the placement.

The other regions are files of their own: `art/centre.blend`, `oldTown.blend`, `industry.blend` and `hill.blend`. Their trees, lamps and street furniture are links to the models of `coast.blend`, so a changed bench changes everywhere, and only their places are exported. Keep the files in the same folder. The buildings of the centre are in `centre.blend` itself and were made by `centre_kit.py`, and those of the old town came from `old_kit.py` in the same way. The buildings, landmarks and yard goods of the industry come from `industry_kit.py`, and its script only builds where the ground is level enough for the floor of a building. The shop of Rıfat, the garage of Master Nazım, the containers, the crane, the floodlights and the wagons come from `yard_kit.py`. The old railway is the `railway` of `map.json`: the game sinks its rails into the asphalt along the points, and the script puts the wagons where they leave the road, so build `industry` again after moving its end. The rails are only for the eye. Around the roads and lots of `terrain.bare` the ground is gravel and old concrete instead of grass. `build_regions.py -- centre` made the first placement and refuses to replace a file without `--replace`. In the canyon it also sets the guard rails, bend signs and boulders by the shape of the terrain, so build `hill` again after changing the heights there. The stops along the road of the hill come from `hill_kit.py` and `hill_west_kit.py`, such as the tea garden, the petrol station, the wedding hall and the villas. The parked cars are `carsOnShow` in `map.json` (`x y z degrees`, with `y` above the ground), the ribbon follows the wedding car when `hill` is built again, and `SIGNS` holds the road signs, and `VIEW` in `build_regions.py` keeps trees out of the view over the town.

Stop lines and zebra crossings follow from the roads (`src/town/crossings.js`). A `trafficLight` or `trafficMast` belongs to the stop line beside it and takes turns with the others at its junction. How long each colour lasts is in `src/data/signals.json`, the Signals tab. `npm test` finds lights without a stop line, and streets of the centre without a light.

After moving a road that meets the coast, run `make_way.py`. It moves what stands on the new road to the scene "Made way" of `coast.blend`, deletes nothing, and brings things back when a road leaves their place.

The cafe and the hospital are models of the story and are placed by `landmarks` in `map.json`. The first scene plays at the cafe in the town.

## Drift events and money

`src/data/events.json`, the Events tab of the F2 panel, holds the events and what they pay. An event has

- a `type`: `points` until the finish, the longest `chain` in seconds, or seconds beside the wall (`nearWall`, counted from the step `timedFrom` in `scoring.json`),
- a `route` such as `ring 425 1272`: the road in `map.json`, the metre it starts at and the metre it ends at. A smaller second number runs the other way. After a comma the route goes on along another road from where the last one ended, as in `stairStreet 20 336, wallStreet 399 79`, and `corner` in `road` says how many metres are rounded on each side of the turn,
- three `goals` and the `money` for each. Goals reached before pay `repeatShare` of it.

The name comes from the locale files (`eventSeafront` for `seafront`). On a closed road the numbers may lead around it several times, as in `plaza 200 -453`. Barriers close every side street, bay and lot along the route by themselves. `npm test` lets a self-driving car take every event, looks for gaps in the barriers and for things standing where the finish gate goes.

`freeDrift` is the pay for a chain outside of events. A crash loses it. Money and results belong to a saved game. Free driving with the cars of the garage pays nothing.

The barrier, the gate and the signs are `art/events.blend`, exported with `export_models.py -- events`. `build_events.py` adds the models the file lacks and leaves the others alone.

The small map shows the way to the place chosen on the big map (M), or to the goal of the story, and the events and shops within `startsWithin` metres. The colours, the margin and when a place counts as reached are in `src/data/minimap.json`.

## Shops

The dealer and the workshop in the town use the menus of the garage, with the money and the cars of the saved game. `src/data/shops.json`, the Shops tab of the F2 panel, holds the prices, where the signs hang (`at`), where the car stands afterwards (`exit`, with its direction in degrees) and how many greetings the locale files have for each shop (`galleryHello1`). While the menus are open the car stands at `at` and looks to `facing`. Stock parts are free, and a part that was bought once stays with its car. Stance and number plate cost nothing. The dealer buys a car back for `sellShare` of its price and of the parts bought for it, but never the last one.

A saved game drives the car from `src/data/car.json` until the player enters a shop. From then on it keeps its own copy.

## Missions

`src/data/missions.json`, the Missions tab of the F2 panel, holds the chapters in their order. A chapter shows its `scene`, or begins with a call that is only heard while the player drives on. `talk` holds the lines of such a call, each as who speaks and the text, like `nazim storyFetch`. A third word is another name to show for the speaker, and `wait 2` is a silence of two seconds. No event or shop opens during a call. As a chapter begins, its name is written in the corner for as long as `title` says. A chapter is done with

- the drift event named in `event`, or
- the arrival at a place in `goals`, named in `goal`. It then begins with a call that the player answers while driving. Until the arrival it rains by `mood` and the `messages` come in one by one. There is no time limit. `afterCaller` names someone else as the writer of `after`, and `writers` the writer of single messages. `ending` is the last scene, `gift` the money it brings and `after` the messages that follow it.

A chapter may also have a `meeting`, a scene shown at its goal, followed by its `event`. One star there leads to the `ending`. Until the meeting that event is not in the town. Without an `event` the ending follows the meeting at once. `caller` is the locale name of whoever calls and writes, Efe's father if it is left out. `exit` names the goal where the car stands after the chapter. A goal with `stopSpeed` waits until the car stands still, and its traffic light stays red for a car within `redWithin` metres. `pace` gives the messages of one chapter their own times. A chapter with `part` has a parcel on the bonnet in its event, and the `part` of the whole file says when it flies off.

A chapter can be driven against the clock. `time` asks for an `averageKmh` over the way to the goal and adds `extraSeconds`, so the time fits wherever the drive begins. The clock slows down with the game while drifting. When it runs out only that drive starts again, and `countdown` holds how many of the last seconds are red and how long the car rolls out. `then` is a second drive after the meeting, with its own `goal`, `time`, `passenger` and `wears`. `callFrom` keeps the phone silent until the car is that many metres away from the goal. `coming` names the next chapter on the last card, or nobody while it is empty.

An event with `"load": true` in `events.json` ties the things of Efe's flat on the roof. `src/data/load.json`, the Load tab, holds their places, how hard a hit shakes one off and where it lands. Each thing still there multiplies the points. The last scene shows only what was left. The models were made by `scripts/blender/moving.py`.

The cat, asleep, sitting and held, comes from `scripts/blender/cat.py`, and the flat full of servers with the front of its house from `server_flat.py`. In a shot `cat` names its pose, what it looks at and between which seconds it opens one eye (`wakes`), and `servers` says from 0 to 1 how hard the servers work. How they move is under `cat` and `servers` in `story.json`.

A chapter with a `search` begins its way with looking for something. It holds rounds of places: those of a round come in any order, and the next round opens after the last of them. The maps show a wide circle for each (`circle`: x, z and radius) instead of a point. A drift inside the circle lets the player hear the `sound` of the place, and the edge of the small map shows where it came from, so it works without sound as well. Whoever stops within `near` metres of the person there talks with them without leaving the road. The `places` under `search` hold who stands where, measured from a place in `story.json`, with what beside them and the lines of the talk. Once everything is found, the chapter goes on to its `goal`. `giftName` is another name for the money on the last screen. The rules are in `src/story/search.js`, the people in `src/story/search-stage.js`.

After an event the car rolls out by itself while the camera swings to its front, and the result opens then. `src/data/finish.json`, the Finish tab, holds the time, the shot and the braking.

`call` and `messages` hold the times. The font of the mission names is Yesteryear (SIL Open Font License), from the package `@fontsource/yesteryear`. Texts are in the locale files. `coming` is the title shown on the last screen as the next chapter.

## Story scenes

The scenes are in `src/data/story.json` and need a title in the locale files (`chapterFirst` for `first`). Between the chapters the player drives freely around the town. A saved game continues with its first unfinished chapter, so new chapters join old saves by themselves. Seen scenes can be watched again from the saved games.

The first chapter teaches the moves while the player drives. When each hint appears and what counts as made is in `src/data/tutorial.json`. Every saved game remembers its learned moves.

The drive behind the main menu and its camera shots are in `src/data/showcase.json`. `routes` lists the roads of the town it takes in turn, written like those of the drift events.

Scenes are described shot by shot: length, camera, who stands where, poses, spoken line, music and weather. Whatever a shot leaves out stays as it was in the shot before. A scene with a `goal` plays where that goal of `missions.json` is: x is to the left of the waiting car and z ahead of it. `signal` sets its traffic light, `headlights` dims the car for people in front of it, and `props` says who holds what. On the Story tab of the F2 panel you can choose a shot, repeat it and change it while it plays. Spoken lines are in `src/locales`.

`places` lists the models of every place a shot can use as its `location`. A place with a `spot` is a corner of the town itself, given as x, z and the direction it faces. `light` in a scene or a shot picks another light than that of its place. The models are in `art` and exported like the characters. `build_set.py` made the first versions. `-- --add interior` only adds what a file lacks. Klod has no body: `klod.blend` is a screen, and the game draws the face on it. `klod` in `src/data/characters.json` holds its colours and moods.

A prop can be in one hand (`efe right`), carried or pushed with both (`efe both`, at `carried`), on another prop (`cart cartTop`) or at a named place (`klodPlace`, turned by `lies`). `held.props` in `story.json` holds these positions. With `ground` a prop lies on the road the way it rises there, and `falls` in a shot lets one drop from its place. A place in `places` can have a level `floor` up to a line in `front`, for people inside a building. A few shot settings belong to the office: `lift` is the part of the shot in which the doors open, `chair` turns the manager's chair between two angles and an actor with `rides` sits in it, `mind` is the mood of Klod and `badge` shows Efe's card on it. `phoneFrom` is the name on the phone. A line of `klod` sounds like a phone when its screen is not in the picture.
