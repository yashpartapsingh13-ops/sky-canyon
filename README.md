# Sky canyon

A fighter-jet game that runs in the browser, built with [three.js](https://threejs.org) (r128). Fly an F/A-18 with a real flight model over an open
world of mountains, forests and lakes.

- **Thirteen missions** with spoken radio, checkpoints, cut-scenes, grades and three bonus goals each: First flight (a flying lesson), Scramble, The runner, Under the radar, Four against eight, Road block, Night watch, Nobody left behind, Thunderhead, Angel Six, The raid, Black canyon, Red Kite
- **Your squadron**: Rook, Wren and Moose fly with you, follow four orders, get hit, go home or bail out
- **Emergencies**: hits break engines, hydraulics and displays or start a fire. One extinguisher bottle, warnings from the aircraft, and when nothing helps an ejection seat, a parachute you can steer and a rescue helicopter
- **Hangar**: paint jobs earned with bonus goals, and a special weapon: quad missiles (four targets at once) or rockets
- **Storms** with real lightning strikes, thunder that arrives late, rain curtains, water streaming over the canopy and whitecaps on the lakes; a photo mode in the pause menu
- **Life on the lakes**: humpback whales that leap, blow and dive, sailing and fishing boats with wakes, gulls that scatter when you come by, hot-air balloons that glow at night. Fly low over the water and the jet tears a white trail out of it
- **Endless**: waves that keep getting better, bombers every third, an ace every fifth
- **Air race**: twenty gates against gold, silver, bronze and your own best split times
- **Free flight**: take off, explore, land at the other airfield

Made with Claude (Anthropic).

![A humpback whale leaps out of the lake as the jet passes](fx/whale.webp)

![Over the lake](fx/title.webp)

## Play it

**Easiest:** open `play-offline/Sky canyon.html` in Chrome, Edge, Firefox or Safari (double-click it). Everything is inside that one file; it needs no internet.
(The file is not in the repository; make it with `python3 tools/build_offline.py`.)

**From the source files:** browsers block parts of the game when it is opened straight from disk, so serve the folder and open the address it prints:

```
cd sky-canyon
python3 -m http.server 8000
```

## Controls

| Action | Keyboard and mouse | Controller |
|---|---|---|
| Steer | Mouse, or W A S D, or arrows | Left stick |
| Faster, afterburner | Shift | RT |
| Slower, air and wheel brake | Q | LT |
| Gun | Space or left click | A |
| Missile | E or right click | B |
| Flares | F | X |
| Switch to the special weapon | R | L3 |
| Next target | Tab | D-pad left |
| Look at the target | hold V | hold Y |
| Squadron: attack my target, cover me, form up, fight freely | 1 2 3 4 | Back (next order) |
| Fire extinguisher | H | Back (while burning) |
| Eject | hold J | hold L3 and R3 |
| Rudder | Z X | LB RB |
| Landing gear | G | D-pad down |
| Cockpit or outside | C | D-pad up |
| Pause | Esc or P | Start |

On phones and tablets: drag to steer, buttons for the rest. Let go of Shift or Q and the jet holds the speed it has. Lift off at about 250 km/h.
To land, lower the gear with G, slow down to about 260 km/h with Q and touch down sinking slower than 5 m/s.

## Project layout

```
index.html            page markup: menus and touch buttons
css/style.css         the menus, styled after airfield signs
js/game.js            the game itself (see below)
js/missions.js        the missions, each a script that reads from top to bottom
js/scenes.js          the cut scenes: a list of shots for every mission
js/audio.js           sound mixing and music
music/, fonts/, vendor/  music, typefaces, three.js
assets/f18.js         the player jet: geometry and textures
assets/su57.js        the enemy jet
assets/nature.js      trees, boulder and ground textures
assets/range.js       heights of the mountain range
assets/units.js       bomber, missile truck, radar truck, supply truck
assets/cockpit.js     the pilot's cockpit: geometry, textures and baked light
assets/people.js      the pilot and the ground crew
assets/rescue.js      rescue helicopter, parachute, ejection seat
assets/storm.js       photographs of lightning, cut out of the night sky
assets/life.js        whale, boats, balloons and gulls
assets/sounds.js      recorded sounds
assets/voices.js      the radio voices
assets/buildings.js   houses, chapel, barn, airfield buildings, fuel truck and grass
assets-src/           the downloaded models and materials as they came, with their licences, and the converted pieces (baked/).
                      Not needed to play: leave this folder out when you put the game online
fx/flame.webp         fire flipbook (64 frames) baked from a fluid simulation
fx/boom.webp          explosion flipbook
fx/smoke.webp         volumetric smoke-puff flipbook
tools/sim.py          the offline fire / explosion / smoke simulation that makes fx/*.webp
tools/preview.py      colours a flipbook the way the game does, to check it by eye
tools/blender/        turns the downloads into the files in assets/ (runs in Blender)
tools/erode.mjs       grows the mountain range: uplift, rivers, hard rock layers and landslides (about 12 seconds)
tools/safe.sh         runs one heavy job at a time, at low priority, and stops it if memory gets tight
tools/build_sounds.py cuts the recordings and music into game sounds
tools/add_sounds.py   adds the emergency, helicopter, storm, whale and bird sounds (run it after build_sounds.py)
tools/build_lightning.py  cuts the lightning out of NASA's photographs -> assets/storm.js
tools/voice_*         lists the radio lines, groups them into takes to record, finds each line in a take
tools/build_voices.py cuts the takes into lines and makes them sound like a cockpit radio
tools/build_offline.py  rebuilds play-offline/Sky canyon.html from the source files
play-offline/Sky canyon.html  single-file build
```

### Inside js/game.js (top to bottom)

- **Settings and terrain maths**: the mountain range (`range`, `mount`: a simulated height map plus fine rock detail), the river
  canyon, lakes, the two airfields (`AIRPORTS`, `apShape`) and the road network (`rnet`). `H(x, z)` gives ground height anywhere.
- **Ray tracing** (`GL_RT`, `HM`): the ground is kept on the GPU as height maps; rays marched through them give mountain
  shadows (`sunRT`), sky light and light bounced off sunny slopes (`HM.mat`, read with `giAt`), and hide clouds behind peaks.
- **Shaders**: sky and atmosphere (`GL_SKY`), terrain surface (`GL_TER`), volumetric clouds (`cloudMat`), water. The picture is
  rendered in HDR and tone mapped once at the end (`GL_TONE`, `GRADE`).
- **Forests** (`updTrees`, `plantTrees`, `TSH`): full tree models close up, lighter ones further out, pictures of the tree from 24
  directions beyond that, and a shadow map drawn from the sun for the trees around the camera.
- **World building**: rocks, villages, cars, airfields (runway texture, lights, PAPI), and the open-world
  terrain tiles streamed around the camera with a coarse far ring (`updTiles`, `buildFar`).
- **The jet**: loads the Blender model and splits it into moving and breakable parts (`buildJet`), landing gear (`GEAR`), afterburner.
- **Effects**: particle systems, the simulated-fire flipbooks (`makeFB`, `fbEmit`), fire lights, wrecks, tracers, break-up debris.
- **Smoke ribbons** (`RIB`), fragments, sparks, shock waves and heat haze (`heatHaze`); **storm** (`WX`): rain, lightning, thunder, wet lens, gusts; the cloud ceiling is `stormSky`, the rain on the canopy `CKW`.
- **Water** (`waterNormals`, `GL_WATER`): waves from a wind spectrum at five sizes, each moving at the speed real waves of that length have; the mirror image is spread by the slopes. **Spray and foam** (`SEA`), **whales, boats, gulls, balloons** (`LIFE`).
- **Sharp picture at less cost** (`TAA`): the finished picture has every pixel of the screen. The world behind it is drawn with about 1.9 million pixels, slightly shifted in every frame, and put together from the frames before. `autoRes` may lower that a little, never much: it saves almost nothing. `PACE` keeps the time between frames even.
- **No stops** (`warmDraw`, `TLC`): everything that can appear is drawn once while loading; landscape tiles are remembered, and those for the next shot of a film are worked out during the current one.
- **Combat**: special weapons (`SPW`), flak (`FLAK`), units (`UDEF`, `spawnUnit`), how enemies fly and fight (`airAI`, `turnTo`), missile trucks (`groundAI`), missiles and flares, target lock.
- **Cockpit**: the model is lit by the real sun with its own shadow map; `ckMat` adds the baked sky light and reflections that turn with the jet. Displays: `drawHUD`, radar `drawFCR`, stores `drawSMS`, moving map `drawSA`, flight controls `drawFCS`, attitude `drawADI`, up-front panel `drawUF`, engines and fuel `drawEFD`, threats `drawRWR` (one is redrawn at a time). Warning lamps, dials, handles and mirrors: `updInstruments`.
- **Cut scenes** (`FILM`, `js/scenes.js`): every shot puts its actors in place, flies them and has one camera (`ride` on the aircraft, `lev` beside it, `trip` on a tripod, `pit` in the cockpit, `hand` hands over to the player). The lens blur (`DOF`) uses the distance that every material writes into the picture's fourth channel. In a mission script, `yield m.film('name')` plays a scene and waits for it.
- **Damage** (`SYS`): what breaks at which hull strength, fire, the extinguisher, caution tones and the pilot's stress, which drives breathing, heartbeat and tunnel vision. **Ejection** (`EJ`), rescue gear (`RSC`).
- **Squadron** (`SQ`): orders, status and losses of the wingmen; how they fly is in `airAI`, the helicopter in `heliAI`.
- **People** (`PPL`): the seated pilot and the crew, whose poses blend from one to the other.
- **Gun** (`GUN`): muzzle flash and gun gas at the port on the nose; every third shell is a tracer.
- **Session**: mouse flying (`steer`), controller (`GP`), mission runner (`MS`), opening shots (`CIN`), kill camera (`KC`), start, checkpoints and results.
- **Hangar paints** (`PAINTS`, drawn in the shader `GL_PAINT`) and **photo mode** (`PHOTO`).
- **Display** (`drawOverlay`), **main loop and cameras** (`update`), **menus** (`UI`) and the mission **chart** drawn from the terrain (`CHART`).

## Making changes

Edit the files, reload the page, and run `python tools/build_offline.py` to refresh the single-file build.

To rebuild the models after changing them (each takes about 10 seconds, on the processor only). Run them one at a time:

```
B="/Applications/Blender.app/Contents/MacOS/Blender -b -t 4 -P"
tools/safe.sh $B tools/blender/build_f18.py              # player jet  -> assets/f18.js
tools/safe.sh $B tools/blender/build_su57.py             # enemy jet   -> assets/su57.js
tools/safe.sh $B tools/blender/build_trees.py -- pine    # also: spruce, broadleaf, rock
tools/safe.sh $B tools/blender/build_ground.py           # ground textures
python3 tools/blender/pack_nature.py                     # joins trees, rock and ground -> assets/nature.js
tools/safe.sh $B tools/blender/build_units.py -- ural     # also: radartruck, pantsir, tu22; then: python3 tools/blender/pack_units.py
tools/safe.sh $B tools/blender/build_cars.py             # traffic, then run pack_buildings.py
tools/safe.sh $B tools/blender/build_explosion.py -- <vdb folder>   # crash explosion -> fx/crash.webp
tools/safe.sh $B tools/blender/build_buildings.py        # buildings, truck and grass (add "-- chalet" for just one)
python3 tools/blender/pack_buildings.py                  # joins them -> assets/buildings.js
```

The cockpit takes about two minutes. `look front` (or `left`, `right`, `panel`) in place of `bake` renders a quick picture instead:

```
tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_cockpit.py -- bake
python3 tools/blender/pack_cockpit.py                    # -> assets/cockpit.js
```

The ground crew are MakeHuman people from the free [MPFB](https://static.makehumancommunity.org/mpfb.html) extension for Blender (install it with its "makehuman system assets" pack).
The pilot has no skeleton of its own; the script gives it joints and poses it:

```
tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_humans.py
tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_people.py     # add "-- look" for a picture
python3 tools/blender/pack_people.py                     # -> assets/people.js
tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_rescue.py      # helicopter, parachute, seat
python3 tools/blender/pack_rescue.py                     # -> assets/rescue.js
tools/safe.sh /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 -P tools/blender/build_life.py        # whale, boats, balloons, gulls
python3 tools/blender/pack_life.py                       # -> assets/life.js
```

Radio voices: every line in the missions and cut scenes has a recording, found by speaker and exact text. A changed or new line needs a new take
(a line without one still shows as a subtitle, silently):

```
node tools/voice_lines.js                 # all lines
node tools/voice_takes.js                 # -> assets-src/voice/takes.json, the text to record; save each take as assets-src/voice/<id>.mp3
python3 tools/voice_align.py              # finds the lines in takes that came without word timings
python3 tools/build_voices.py             # -> assets/voices.js
```

To regenerate the fire textures (takes a few minutes):

```
pip install numpy scipy pillow
python tools/sim.py fx            # writes fx/flame.webp, fx/boom.webp, fx/smoke.webp
python tools/preview.py fx/flame.webp flame preview.png
```

## How the jet flies

The flight model (`FLT` in `js/game.js`) follows the real F/A-18E: weight 19.2 t, wing 46.45 m2, two engines with about 98 kN each in afterburner.
Lift and drag against angle of attack are NASA's fitted wind-tunnel curves for the F-18, so hard turns cost speed, slow flight ends in a stall and
drag rises sharply near Mach 1. The stick asks for G and roll rate, as in the real fly-by-wire system (limit 7.5 G).

`node tools/flight_test.mjs` flies measured manoeuvres and prints them next to published figures:

| | Game | Real |
|---|---|---|
| Sustained turn, sea level | 17.9 deg/s | 18 deg/s |
| Sustained turn, 15,000 ft | 12.0 deg/s | 11.6 deg/s |
| Climb energy at Mach 0.9, 10,000 ft | 598 ft/s | 600-699 ft/s |
| Approach, nose angle | 8 deg | 8.1 deg |

Sources: Cao, Garrett, Hoffman, Stalford, [NASA CR-187469](https://ntrs.nasa.gov/citations/19910004091) (lift and drag); GAO/NSIAD-96-98, Navy figures as
quoted in [this discussion](https://forum.warthunder.com/t/boeing-f-a-18e-f-super-hornet-technical-data-and-discussion/20295) (turn rates, climb energy);
[NAVAIR](https://www.navair.navy.mil/product/FA-18EF-Super-Hornet) (engines, size). Roll rate (200 deg/s) and engine spool times are estimates.

## Credits

- three.js r128 (MIT licence), in `vendor/`.
- Ground crew: bodies, faces, skin, hair and clothes made with [MPFB](https://static.makehumancommunity.org/mpfb.html), the MakeHuman generator for Blender (assets CC0).
- Rescue gear: ["SH-60B Seahawk Helicopter"](https://sketchfab.com/3d-models/sh-60b-seahawk-helicopter-558373489bc145e292342efbe4b982ed) by [MirzaArrafiERV_45](https://sketchfab.com/MirzaArrafiERV_45), ["Army Parachute"](https://sketchfab.com/3d-models/army-parachute-af52e08feebc4d94a244692212ac25bb) by [amaraklov](https://sketchfab.com/amaraklov), ["Fighter Jet Ejection Seat"](https://sketchfab.com/3d-models/fighter-jet-ejection-seat-d7ba3a2437d64dfe8309f4a557db8cd7) by [k.botond431](https://sketchfab.com/k.botond431), all [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: simplified, split into parts, recoloured, shading baked.
- Lightning: photographs by NASA / Kennedy Space Center (public domain): KSC-20220610-PH-NAS01_0005, _0007 and _0009, KSC-20220912-PH-NAS01_0002 and _0004, KSC-20220914-PH-NAS01_0004, from [images.nasa.gov](https://images.nasa.gov). NASA does not endorse this game.
- Life on the lakes: ["High-Poly Humbpack Whale"](https://sketchfab.com/3d-models/high-poly-humbpack-whale-5a6a09f1c27e4d0f890f2a30c10d7a81) by [K9239](https://sketchfab.com/K9239), ["Sailboat"](https://sketchfab.com/3d-models/sailboat-76d0b1e24be14d2f9a524bfce3001aeb) by [Sergei](https://sketchfab.com/sergeif), ["Fisher boat"](https://sketchfab.com/3d-models/fisher-boat-385b039e95754dca8d8c045ed0c515cf) by [Batuhan13](https://sketchfab.com/Batuhan13),
  ["PBR Hot Air Balloons"](https://sketchfab.com/3d-models/pbr-hot-air-balloons-b7931f6bde8f4e4694f6bb2f9f24b39b) by [Ferocious Industries](https://sketchfab.com/ferociousindustries.matthias) and ["Seagulls animated"](https://sketchfab.com/3d-models/seagulls-animated-73aed843190a4dfda55f2b65cc0f8d63) by [vicente betoret ferrero](https://sketchfab.com/deathcow), all [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Changed: simplified, textures packed into one, shading baked, the whale and the gulls set in motion by the game.
- Radio voices: generated with [ElevenLabs](https://elevenlabs.io) (model Eleven v4; library voices Samara X, Mason, Jonathan, Maxim, Mar, Brian, Matt D and Quin), cut and filtered by `tools/build_voices.py`.
- Pilot and deck helmets: ["Fighter Pilot Character"](https://sketchfab.com/3d-models/fighter-pilot-character-9c53b42d13994cefa8916729021b3104) by [SoftNote](https://sketchfab.com/softnote) and ["aircraft carrier set (carrier crew)"](https://sketchfab.com/3d-models/aircraft-carrier-set-carrier-crew-a16ff70624824a09b7d408b0bfcc2689) by [waelXcm](https://sketchfab.com/waelXcm), both [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed: simplified, posed, recoloured.
- Cockpit: made for this game by script (`tools/blender/build_cockpit.py`). Layout and proportions follow NASA's drawing of the F/A-18 cockpit, image ARC-1993-AC83-0499-34 (public domain).
- Fonts: Sofia Sans Condensed and Extra Condensed by Lettersoup, B612 and B612 Mono made for Airbus cockpits (all SIL Open Font Licence).
- Music by [Kevin MacLeod](https://incompetech.com), licensed under [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), shortened: "Americana", "Oppressive Gloom", "Five Armies", "The Descent", "Black Vortex", "Full On", "Discovery Hit".
- Sounds: recordings from [freesound.org](https://freesound.org), all CC0, cut by `tools/build_sounds.py` and `tools/add_sounds.py`: [256519](https://freesound.org/s/256519/), [787636](https://freesound.org/s/787636/), [620310](https://freesound.org/s/620310/), [437929](https://freesound.org/s/437929/), [676005](https://freesound.org/s/676005/), [870602](https://freesound.org/s/870602/), [854493](https://freesound.org/s/854493/), [534855](https://freesound.org/s/534855/), [162445](https://freesound.org/s/162445/), [883850](https://freesound.org/s/883850/), [104883](https://freesound.org/s/104883/), [829068](https://freesound.org/s/829068/), [611449](https://freesound.org/s/611449/), [621817](https://freesound.org/s/621817/), [151858](https://freesound.org/s/151858/), [135495](https://freesound.org/s/135495/), [135496](https://freesound.org/s/135496/), [324370](https://freesound.org/s/324370/), [751345](https://freesound.org/s/751345/), [618489](https://freesound.org/s/618489/), [250200](https://freesound.org/s/250200/), [784660](https://freesound.org/s/784660/), [703247](https://freesound.org/s/703247/), [182050](https://freesound.org/s/182050/), [267893](https://freesound.org/s/267893/), [351371](https://freesound.org/s/351371/), [116645](https://freesound.org/s/116645/), [30932](https://freesound.org/s/30932/), [760245](https://freesound.org/s/760245/), [47646](https://freesound.org/s/47646/), [569666](https://freesound.org/s/569666/), [457037](https://freesound.org/s/457037/), [375999](https://freesound.org/s/375999/), [675992](https://freesound.org/s/675992/), [691710](https://freesound.org/s/691710/), [699823](https://freesound.org/s/699823/), [840628](https://freesound.org/s/840628/), [574412](https://freesound.org/s/574412/), [616992](https://freesound.org/s/616992/), [717844](https://freesound.org/s/717844/), [615844](https://freesound.org/s/615844/), [765793](https://freesound.org/s/765793/), [574674](https://freesound.org/s/574674/), [533985](https://freesound.org/s/533985/), [171945](https://freesound.org/s/171945/), [583348](https://freesound.org/s/583348/), [560886](https://freesound.org/s/560886/), [512099](https://freesound.org/s/512099/).
- Bomber: ["Tu-22M3"](https://sketchfab.com/3d-models/da59874e999a41f4a73da4c0bc5d1f43) by [shermannwolf](https://sketchfab.com/shermannwolf). Missile truck: ["Pantsir-S1"](https://sketchfab.com/3d-models/3cb67b0bae10418190e7ce32142231e4) by [SanderWolf_](https://sketchfab.com/SanderWolf_).
  Radar: ["Renault TRM Radar Truck"](https://sketchfab.com/3d-models/1ad95e5724624a3bba7d36a686817efc) by [MirzaArrafiERV_45](https://sketchfab.com/MirzaArrafiERV_45). Supply truck: ["Ural 4320"](https://sketchfab.com/3d-models/f953c51a5dbc4a15949f4dcc0905c4e8) by [davidbroutian](https://sketchfab.com/davidbroutian).
  All CC BY 4.0. Changed: simplified, interiors removed, textures packed into one, shading baked.
- Jet: this work is based on ["Boeing F/A-18E/F "Super Hornet""](https://sketchfab.com/3d-models/boeing-fa-18ef-super-hornet-f71e9fea01e24fea9b1b380161d21d38)
  by [andertan](https://sketchfab.com/andertan), licensed under [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/).
  Changed: lettering corrected, split into parts, textures packed into one, shading baked.
- Enemy jet: based on ["Sukhoi Su-57 "Felon""](https://sketchfab.com/3d-models/09d546b4355c4fa6882ca46e05069bee) by [andertan](https://sketchfab.com/andertan), CC BY 4.0. Changed: simplified, textures packed, shading baked.
- Trees, all [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed (simplified, recoloured, far views rendered):
  ["Pine Tree [Game-ready]"](https://sketchfab.com/3d-models/dc3fbd9205cf4027a4455d1f415e0478) by [Oskar "K1TT3N" Adamczyk](https://sketchfab.com/K1TT3N),
  ["Spruce"](https://sketchfab.com/3d-models/a50a5df3164246a5af97992cec33a143) by [evolveduk](https://sketchfab.com/evolveduk),
  ["Broadleaf"](https://sketchfab.com/3d-models/027107ab70c14708b10daf3f739f2a2f) by [SCADL & Co](https://sketchfab.com/scadl).
- Boulder: ["HQ Big Rock"](https://sketchfab.com/3d-models/38090ffb26b345c185c615b51fb1beb6) by [NOT_Lonely](https://sketchfab.com/not_lonely), CC BY 4.0, changed (simplified, recoloured).
- Buildings and grass, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed (rescaled, simplified, colours and shading baked into one texture each):
  ["Alpine Chalet house"](https://sketchfab.com/3d-models/2ac40506a2d74e60be6e9df6657a6367) and ["Airport Building"](https://sketchfab.com/3d-models/31f007ca421840509221c3c7a1db8622) by [Gerhald](https://sketchfab.com/Gerhald),
  ["Wooden Cabin"](https://sketchfab.com/3d-models/c90674a377864ac1b8fd141ad1917ee3) by [donnichols](https://sketchfab.com/donnichols),
  ["American Old Barn"](https://sketchfab.com/3d-models/1d0b768a8e2449de990b3f69f94c5db6) by [andrewriddle](https://sketchfab.com/andrewriddle),
  ["Air Traffic Control Tower"](https://sketchfab.com/3d-models/84f215391662453680e646649d42b264) by [abass20](https://sketchfab.com/abass20),
  ["j type hanger"](https://sketchfab.com/3d-models/d86713d61b4941378a6ad21569e0cbac) by [ElectricLeo](https://sketchfab.com/ElectricLeo),
  ["Fuel Truck"](https://sketchfab.com/3d-models/443da3cd0f4547c980e52168bfbe7b76) by [simonthedigger](https://sketchfab.com/abdullahjavedyo90) (carries Shell logos, which are a trademark of their owner),
  ["Grass pack"](https://sketchfab.com/3d-models/422f42f618d342c6958b02613dc57403) by [LOLIPOP](https://sketchfab.com/lolipop_1707).
- Chapel: "Chapel" by Kyb3r Project, from BlenderKit (royalty free).
- Street and apron lamps: ["Street Light"](https://sketchfab.com/3d-models/2d44b333f56c4faaab1bd2007868cc37) by [KloWorks](https://sketchfab.com/kloworks), CC BY 4.0. Changed: simplified, resized, texture packed.
- Traffic: ["Kiri '10"](https://sketchfab.com/3d-models/kiri-10-low-poly-model-7fd6e15785fa4aa9bfd6e31eb7c97ba6), ["Kiri '94"](https://sketchfab.com/3d-models/kiri-94-low-poly-model-b92072c8cd9d4ee6b3c0be45de48223c) and ["LCT 3000 '07"](https://sketchfab.com/3d-models/lct-3000-07-low-poly-model-3be03b6a43aa41898c9ca806b8787052) by [Daniel Zhabotinsky](https://sketchfab.com/DanielZhabotinsky),
  ["Generic 80s european car"](https://sketchfab.com/3d-models/generic-80s-european-car-af108d4773df4722a62420f65dd5b8fe) by [Henry VIII](https://sketchfab.com/henryviii), all CC BY 4.0. Changed: simplified, interiors removed, textures packed, repainted.
- Crash explosion: "Ground Explosion Animated" by BleachedBroccoli Medvešek, BlenderKit (royalty free). Its simulated smoke and fire is stored as pictures in `fx/crash.webp`.
- Cliffs, rock slabs, alpine meadow and snow: Marble Cliff 04, Marble Cliff 05, Aerial Rocks 02, Rocky Terrain 02 and Snow Field Aerial, drone scans by [Poly Haven](https://polyhaven.com) (CC0). Prepared by `tools/build_scans.py`.
- Tarmac: Asphalt 04 by Poly Haven (CC0), through BlenderKit. Runway markings follow ICAO Annex 14 / UK RA 3514 sizes for a 45 m runway.
- Ground materials from BlenderKit: Cliff Side, Aerial Grass Rock and Forest Floor by Poly Haven (CC0); Rugged Stone Rubble and Soil by Haseeb Ahmed (royalty free).
- Everything else (terrain shape, other textures and models, warning tones, fire) is generated by the code in this folder.
