# Sky canyon

A 3D fighter-jet game that runs in the browser, built with [three.js](https://threejs.org) (r128).
Free flight with take-off and landing, dogfights against enemy jets, and an air race through pylons,
over an open world of mountains, forests, lakes, roads and two airfields.

Made with Claude (Anthropic).

## Play it

**Easiest:** open `play-offline/Sky canyon.html` in Chrome, Edge, Firefox or Safari (double-click it).
Everything is inside that one file. It needs an internet connection, because three.js is loaded from a CDN.

**From the source files:** browsers block WebGL from using image files opened straight from disk, so
serve the folder with any small web server and open the address it prints:

```
cd sky-canyon
python -m http.server 8000
# then open http://localhost:8000
```

The VS Code "Live Server" extension works too. If you open `index.html` directly from disk the game still runs,
but falls back to the simpler fire effect.

**Put it online:** upload the whole `sky-canyon` folder (or just the offline file, renamed to `index.html`)
to any static host, such as GitHub Pages or Netlify.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Pitch and roll | Arrow keys or W A S D | Left stick |
| Afterburner | Shift | Boost |
| Throttle up / down (free flight) | E / Q | Throttle slider |
| Landing gear (free flight) | G | Gear |
| Brakes / speed brake (free flight) | B or Space | Brake |
| Gun / missile (dogfight) | Space or F / E | Fire / Missile |
| Cockpit or chase view | C | Eye button |
| Fullscreen | K | Fullscreen button |
| Pause | P | Pause button |
| Minimap zoom | Click the minimap | Tap the minimap |

Free flight: start on the runway, throttle up, pull up at about 250 km/h, raise the gear with G.
To land, lower the gear, line up with the runway (the head-up display shows centerline and glide-slope lines)
and touch down sinking slower than 5 m/s.

## Project layout

```
index.html            page markup: menus, HUD, buttons; loads three.js, then js/game.js
css/style.css         all styling (HUD, menus, buttons, phone layouts)
js/game.js            the whole game (see below)
assets/f18.js         the player jet: geometry and textures
assets/su57.js        the enemy jet
assets/nature.js      trees, boulder and ground textures
assets/range.js       heights of the mountain range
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
- **Effects**: particle systems, the simulated-fire flipbooks (`makeFB`, `fbEmit`), fire lights, wrecks,
  tracers, missiles, enemy AI, break-up debris.
- **Cockpit**: instrument panel, gauges, attitude ball, radar and weapons screens, head-up display, mirrors.
- **Game loop**: flight physics (`freePhys` for free flight), landing and take-off, HUD, minimap, input.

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
tools/safe.sh $B tools/blender/build_cars.py             # traffic, then run pack_buildings.py
tools/safe.sh $B tools/blender/build_explosion.py -- <vdb folder>   # crash explosion -> fx/crash.webp
tools/safe.sh $B tools/blender/build_buildings.py        # buildings, truck and grass (add "-- chalet" for just one)
python3 tools/blender/pack_buildings.py                  # joins them -> assets/buildings.js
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

- three.js r128 (MIT licence), loaded from cdnjs and jsDelivr.
- Saira Semi Condensed font (SIL Open Font Licence), loaded from Google Fonts.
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
- Everything else (terrain shape, other textures and models, sounds, fire) is generated by the code in this folder.
