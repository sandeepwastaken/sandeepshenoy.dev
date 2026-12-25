# Orbitarium

A universe to fly through in the browser. It opens above Earth. Scroll at anything and the view takes hold of it and keeps
going, down to the surface of a star, the ground of a planet, the inside of a nebula, or the black hole at the middle of a
galaxy. Scroll out and there are the planets, the stars, the Milky Way, the threads of the cosmic web, the edge of what can be
seen, and past it other universes without end. The sky can still be watched from the ground at a real place and moment. No
photographs of the sky are used; everything is drawn, from measurements where they exist, and the card says what is simulated.

Live at `/projects/orbitarium/` on the portfolio site.

## Run and deploy

It is a static site with no build step, no backend and no API keys.

```sh
# from the portfolio root
python3 -m http.server 8765
# open http://localhost:8765/projects/orbitarium/
```

Deploy by uploading the `projects/orbitarium/` folder as-is (the portfolio's Apache host serves
it like the other projects). Everything is bundled. When a faint dot is chosen, its position on the
sky (and nothing else) is sent to VizieR to learn what it is; a searched name that is not bundled is sent to the CDS name resolver; offline, the bundled objects still work.

Rebuild the data (only needed to change its content; each script names its sources at the top):

```sh
node tools/build-data.mjs     # figures and deep-sky list, data/sky.json
node tools/build-stars.mjs    # nearby and bright stars, data/stars.bin
node tools/build-gaia.mjs     # 1.1 million Gaia stars in 15-degree squares, data/gaia/
node tools/build-deep.mjs     # sizes, tilts and distances of galaxies, nebulae and holes, data/deep.json
node tools/build-exo.mjs      # known planets of other stars, data/planets.json
node tools/build-pairs.mjs <folder of downloaded catalogues>   # 38,900 double and multiple stars, data/pairs.txt
node tools/build-tinted.mjs   # white dwarfs colored by their gas, data/tinted.json
node tools/build-worlds.mjs   # maps of planets and moons, assets/worlds/
python3 tools/build-rocks.py <JPL answer>  # 19,000 real asteroids, data/rocks.bin (see its top)
python3 tools/build-near.py   # 43,475 real nearby galaxies, data/near.bin (see its top for usage)
python3 tools/build-web.py grow <work folder> && python3 tools/build-web.py pack <work folder>   # the cosmic web, data/web.bin and data/matter.bin
```

### Files

| Path | What it is |
|---|---|
| `src/main.js`, `src/view.js`, `src/overlay.js` | The app, the camera and input, labels and markers |
| `src/skygl.js`, `src/gaia.js`, `src/sketch.js` | The live sky, streamed faint stars, small portraits of deep-sky objects |
| `src/dive.js`, `src/engine.js`, `src/gpu.js` | The far half of the zoom, and the clear canvas it draws on |
| `src/roam.js`, `src/cosmos.js` | The camera let loose, and everything it can see from outside: stars at their true places, the Milky Way, galaxies, the cosmic web |
| `src/star.js`, `src/convection.js` | Star surfaces: rising, crowding, splitting cells of gas |
| `src/worlds.js`, `src/system.js`, `src/ground.js`, `src/jets.js` | Planets and moons, their orbits, the faces of worlds nobody has mapped, and the blown weather of gas giants |
| `src/hole.js`, `src/lens.js` | Rays followed through curved space, and galaxy clusters that bend light |
| `src/hearts.js` | How each giant black hole is fed, which decides its look, and the galaxy built around it |
| `src/galaxy.js`, `src/cloud.js`, `src/forge.js` | Galaxies, clusters and nebulae, grown on a worker |
| `src/small.js` | Moons, dwarf planets, asteroids and comets of our own system, and comet tails |
| `src/craft.js` | Space stations, telescopes and probes as real meshes with shadows, where they are, and every tracked satellite |
| `src/glow.js` | Auroras on Earth, geysers on Enceladus, volcanoes on Io |
| `src/mates.js` | Double and multiple stars: their orbits, and what their companions are like |
| `src/moons.js`, `src/blanets.js`, `src/rings.js` | Moons, planets of black holes, and rings |
| `src/tune.js` | Keeps slow machines smooth: measures each frame and trades the least visible detail first, per kind of place |
| `src/land.js`, `src/relief.js`, `src/flora.js` | Air and light near the ground, the ground itself, and the plants and stones on it |
| `src/aurora.js`, `src/lights.js` | Auroras from space down to the ground, and which worlds have them |
| `src/storm.js` | Clouds with depth, lightning, and whatever falls: rain, snow, mushballs, diamonds, glass, iron |
| `src/smoke.js` | Nebulae eaten into pillars and hollows by the light of the stars beside them |
| `src/donor.js` | Stars losing gas to a black hole |
| `src/ages.js`, `src/era.js` | Time let run: the planets of a system pulling on each other for thousands of years |
| `src/bangs.js`, `src/smash.js`, `src/merge.js` | Worlds, stars and black holes about to meet, and what happens when they do |
| `src/rubble.js` | The rocks of a ring, met one by one from inside it |
| `src/remnants.js` | Unlisted neutron stars and black holes with companions and planets, and the real planets of pulsars |
| `src/endless.js` | Unlisted stars, galaxies, dead stars and rare sights, each grown from its number |
| `src/universe.js`, `src/many.js`, `src/kinds.js` | Other universes: their addresses, how they look from outside, and the kinds of galaxies there are |
| `src/names.js` | Names that are numbers said out loud, and the alphabet of each universe |
| `src/wonders.js` | Remnants, jets, light echoes, bubbles, star streams, voids, and stars born from black holes, placed and sized as measured |
| `src/place.js`, `link.php`, `place.php`, `shot.php` | The address that follows the camera, and link previews that show the place |
| `src/finder.js`, `src/seeker.js`, `src/explore.js`, `src/fuzzy.js` | Filters and sliders, the panel that shows them, and search that forgives typos |
| `src/visit.js`, `src/physics.js`, `src/identify.js` | What each object is, its numbers, and looking up faint dots |
| `src/astro.js`, `src/events.js`, `src/catalog.js`, `src/notes.js`, `src/locations.js` | Ephemerides, events, search, notes, sites |

### Using it

Scroll or pinch to zoom, drag to look round, and double-click anything to fly there. Zooming in goes to whatever is under the
cursor, down to its surface; where nothing is, to the nearest thing along that line. The list at the right (on a phone, tap the
name of the place) goes straight to any scale, from Earth to other universes. The browser's Back button returns to the place
before. `/` searches. `W A S D` moves, `R` / `F` goes up and down, `Q` / `E` rolls, `Shift` is three times faster, and speed
follows how far off the nearest thing is. `K` pauses time, `,` `.` step an hour, `[` `]` a day, `Home` returns to now.

Settings hold names, orbits, constellation lines and motion blur (`1` to `4`), and the date and speed of time. **Stand on it**
on a planet's card puts you on its ground. **Back to Earth** returns from anywhere. From the ground, Settings hold the switches
for that view instead (`1` to `6`). A comet's card can jump to the year it passes the Sun, when its tail is out.

**Places to go** searches by filters, sliders or plain words, over listed and unlisted things alike: "planets with a black hole and a
white dwarf", "ringed gas giants without moons", "black hole mergers nearby". Tapping a filter twice rules it out. Events are
measured from wherever the view is, and what is imagined is listed beside what was really found.

A planet with rings can be entered at the rings, down to single rocks.

Everything stands still, as a snapshot, until asked. **Let time run** at a star with planets lets them pull on each other for real,
from a week a second to as fast as the computer can; crowded families can collide. **Back to
today** puts everything back. **Places to go** lists worlds, stars and black holes that are about to meet.

Keep zooming in on a planet to come down to its ground, or below the clouds of a gas giant. Drag there to look up and around.

**Take me somewhere random** throws a point anywhere into the visible universe, every place as likely as any other.

The address bar follows the camera, so copying it shares the exact view: `at` is parsecs from the Sun, `from` how far from that
point and in which direction, `look` where the camera points, `zoom` how far it is zoomed in, `t` the time, `u` which universe. Any word works as `u`, so
`?u=your-name` is a place. Whenever the view comes to rest, and when the address is about to be
copied, a picture of it goes to `shot.php`, which adds the title (`assets/card.png`), and `place.php` puts it in the link's preview. That needs PHP with GD; without it, links work and show the usual picture. Pictures are
decoded and drawn again on arrival, limited per visitor, and those longest unseen are cleared away past 9,000. Seen from the ground, only
a rough location (one degree) goes into the address.

Links to the sky from the ground set the starting state, for example
`#t=2024-04-08T18:36Z&loc=leander&target=Sun` or `#t=2026-11-05T05:30Z&az=103&alt=30&fov=98`.
Keys: `t` (ISO time), `loc` (preset id) or `lat`/`lon`, `az`, `alt`, `fov`, `target` (any search
term), `dive` (0 to 1, how far along the journey).

## How it decides what to show

1. **Nothing changes behind you.** The sky keeps drawing during a journey. Only the thing itself is
   laid over it, and the handover happens while both draw the same small picture.
2. **Measured first.** Positions, distances, sizes, masses, temperatures, spins and tilts come from
   catalogues where they exist. Anything estimated is marked with ≈ or said to be a guess.
3. **Statistics where nobody has looked.** A star without known planets gets a family drawn from
   what surveys find around stars like it: how many, how large, how far apart, in what order. Such
   planets are called imagined. The draw is the same every visit.
4. **Past the catalogues** stars are grown from an index number: 137 billion of them, and 34 billion galaxies' black
   holes. Kinds follow Kroupa's counts, places follow the galaxy's disc, bar and halo, and planets and companions follow
   surveys. None is nearer than 1,000 light-years. Their names are those numbers said as syllables, so a name always leads
   back to the same star: one word is a galaxy, a word and a number a star. Other universes speak differently, and write with
   26 letters of their own out of a pool of 182. Codes of the older kind (`FS 3JZ9-J6GM`) still work.
   Two percent of giant black holes have planets, which theory allows and nobody has seen.
   Four percent of quasars do, all scorched but one planet in 10,000. Dead stars rarely have any: about one in 150, as with pulsars.
   Plants cover at least 30% of any world that has them, seas included. Their color follows the light of their star.
   Some worlds that always face their star are molten below it and frozen behind, with plants in the ring between. Gas giants keep crowds of moons, as ours do.
5. **Black holes at galaxy centers** use the measured mass where there is one (Kormendy & Ho 2013
   and later), an estimate where there is not, and none where none was found (M 33, M 110).
6. **Time changes the sky.** Every frame recomputes the Earth's turning and the planets' places.
7. **Comet tails are worked out grain by grain** (Finson & Probstein 1968): each speck leaves the nucleus on some past day and
   goes its own way, pushed back by sunlight, small ones hardest. The blue tail is gas carried off by the solar wind.
8. **Motion blur** is what a shutter open for a fiftieth of a second would record. Each star, galaxy and rock smears along its own
   path; a planet's picture is smeared by where each spot of it was. It is off when the system asks for reduced motion.

## Data and image sources

| Source | Used for | Terms |
|---|---|---|
| [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy) (Don Cross) | Sun, Moon, planet positions (VSOP87 / ELP-based), precession, rise/set, eclipses, Jupiter's moons, rotation axes, constellation lookup | MIT, vendored |
| [d3-celestial 0.7.35 data](https://github.com/ofrohn/d3-celestial) (Olaf Frohn) | Star positions and magnitudes (XHIP, Anderson & Francis 2012, VizieR V/137D), IAU constellation figures, Messier (SEDS) and SAC deep-sky data, Milky Way Outline Catalog (J. R. Vieira) | BSD-3-Clause |
| HYG 4.1 / AT-HYG (David Nash, astronexus) | Names, distances and types of bright and near stars | CC BY-SA 4.0 |
| [Gaia DR3](https://www.cosmos.esa.int/gaia) (ESA/Gaia/DPAC) | 1.1 million faint stars, and live lookups through [VizieR](https://vizier.cds.unistra.fr/) (CDS) | Gaia data terms: credit ESA/Gaia/DPAC |
| BlackCAT (Corral-Santana 2016), van den Bosch 2016, Milliquas v8, Rakshit 2020 (through VizieR) | `data/holes.json`: 261 weighed or nearby black holes and 28,206 bright quasars and active galaxies, built by `tools/build-holes.mjs` | Cited |
| ATNF Pulsar Catalogue (Manchester 2005, VizieR B/psr) and the papers named | `data/pulsars.json`: 2,524 neutron stars, built by `tools/build-pulsars.mjs` | Cited |
| ORB6 and the Washington Double Star Catalog (USNO), SB9 (Pourbaix 2004), through VizieR | `data/pairs.txt`: double and multiple stars | Cited |
| Hollands 2026, Gentile Fusillo 2021 | `data/tinted.json`: white dwarfs colored by the gas around them | Cited |
| GLADE+, HyperLEDA, Milliquas (through VizieR) | What faint galaxies and quasars are, their distances and sizes | Cited |
| [Tempel, Tamm, Kipper & Tenjes 2016](https://doi.org/10.1051/0004-6361/201527755) (2MASS Redshift Survey, Huchra 2012), through VizieR J/A+A/588/A14 | `data/near.bin`: 43,475 galaxies around ours | Cited |
| [JPL Small-Body Database and Horizons](https://ssd.jpl.nasa.gov/) | Asteroids (`data/rocks.bin`), the orbits of moons, dwarf planets and comets, and the flown paths of nine probes (`data/craft.json`, made by `tools/build-craft.py`) | Public domain |
| [CelesTrak](https://celestrak.org/) | 16,968 active satellites (`data/sats.bin`, made by `tools/build-sats.py`), and the orbits of the ISS, Tiangong and Hubble | Free to use |
| [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) | 6,488 known planets of 4,877 stars | Public, credit requested |
| Green 2024 (supernova remnants), Oei 2024 (Porphyrion), Predehl 2020 (bubbles of the Milky Way), Norris 2022 (ORC 1), ALMA Partnership 2015 (HL Tauri), Reipurth 2019 (HH 212), Koposov 2010 (GD-1), Fabian 2006 (Perseus) | `src/wonders.js`: places, sizes and outlines | Cited |
| van Dokkum 2023 and 2025 ([RBH-1](https://arxiv.org/abs/2302.04888)), van Dokkum 2025 ([the Infinity Galaxy](https://arxiv.org/abs/2506.15618)), Croft 2006 (Minkowski's Object), [Schutte & Reines 2022](https://arxiv.org/abs/2201.08396) (Henize 2-10), Martin 2007 (Mira's tail) | Black holes that make stars, and other rare sights | Cited |
| [NASA 3D Resources](https://science.nasa.gov/3d-resources/) | The models of the ISS, Hubble, Webb, Voyager, Pioneer, New Horizons, Parker and Europa Clipper; wear and scratches are added here | NASA media guidelines |
| [Poly Haven](https://polyhaven.com/) and [ambientCG](https://ambientcg.com/) | Photographs of ground, rock, bark and leaves (`assets/ground.bin`) | CC0 |
| [NASA SVS Deep Star Maps](https://svs.gsfc.nasa.gov/4851) | The Milky Way's glow | Credit: NASA/Goddard SVS, Gaia/ESA |
| [Solar System Scope](https://www.solarsystemscope.com/textures/) | Maps of Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Saturn's rings | CC BY 4.0 |
| [USGS Astrogeology](https://astrogeology.usgs.gov/) | Mosaics of Io, Europa, Ganymede, Callisto | Public domain |
| NASA LOLA and MOLA altimetry | Relief of the Moon and Mars | Public domain |
| CDS Sesame (SIMBAD, NED, VizieR) | Places and other names of deep-sky objects | Cited |
| Wisdom & Holman 1991, Peters 1964, Rozenberg 1966 | How planets are moved through the ages, how black holes spiral in, how much air a look crosses | Cited |
| The Earth project's textures (NASA) | Earth, and the clouds of worlds with weather | See that project |
| [NASA SVS CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) | Moon colour map (LRO WAC based), resized to 4k and 2k | Credit: NASA's Scientific Visualization Studio |
| [NASA GSFC eclipse catalogs](https://eclipse.gsfc.nasa.gov/eclipse.html) | Eclipse dates 2023–2030 and per-eclipse links (all links checked) | NASA public pages |
| IMO Meteor Shower Calendars [2026](https://www.imo.net/files/meteor-shower/cal2026.pdf) and [2027](https://www.imo.net/files/meteor-shower/cal2027.pdf) | Shower peaks, radiants, ZHR | Cited per event |

## Scientific and display limitations

- **Accuracy.** Planet positions are good to about an arcminute or better; the Moon to well under
  its own diameter. Stars use J2000 catalog positions without proper motion (fine for the 2023–2030
  event range). Atmospheric refraction is not applied, so objects near the horizon appear up to
  ~0.6° lower than in reality.
- **Satellites drift.** Their orbits are a snapshot from December 2026. After some weeks the heights and tilts still
  hold, but where each one is along its orbit no longer does. Rerun `tools/build-sats.py` on a fresh list to renew them.
- **Spacecraft** use NASA's own models where there is one. Others are simplified: published sizes and main parts, not every antenna. Which way a probe is
  turned is the usual rule for it (dish to Earth, shield to the Sun), not its logged attitude.
- **Auroras and geysers are simulated.** The ovals and vents are in the right places; how strong they are today is not looked up.
  Geysers and volcanoes run sixty times faster than they do.
- **Rendered, not photographed.** The planets' and moons' maps come from spacecraft; everything
  else is computed. Star surfaces, gas, galaxy arms and the faces of other stars' planets are
  simulations, not images of the real ones.
- **Black holes** follow light through the Kerr geometry. Spin and tilt are measured for a few and
  guessed for the rest; each card says which. The gas around them is simulated.
  Brightness is evened out across the disc, and the far jet is drawn brighter than it would look.
- **Neutron stars** have measured spins and fields; most masses and sizes are typical values. Their
  beams are really radio waves and gamma rays, and each turns at its real speed. Past about ten turns a second the
  beams are drawn as the cone they sweep out, since that is what an eye would see and strobing it could be harmful.
- **Rings** of Jupiter, Uranus and Neptune sit at their measured distances but are drawn much brighter
  than they are. From inside, far rocks are drawn larger than they are and orbits run 40 times faster. Rings of other stars' planets are imagined (`src/rings.js`); none is confirmed yet.
- **Gas giants up close** go finer than any map. Past its limit, wisps are simulated along the winds.
- **Other stars' planets** have measured orbits, but how those orbits are turned on the sky is
  usually unknown. Imagined planets are only possible ones.
- **Double stars** move on measured orbits where there are any. Otherwise only their separation is known, and the
  orbit is a guess that fits it. Stars listed as doubles that merely line up by chance cannot always be told apart.
- **The largest stars** have uncertain distances, so uncertain sizes. Stephenson 2-18 has been put anywhere from about
  1,500 to 2,150 Suns wide.
- **The Milky Way from outside** is a model with our galaxy's size, bar and arms. Nobody has seen it from there.
- **The cosmic web** is real within about 300 million light-years. Past that it is a simulation of how gravity gathers matter
  (`tools/build-web.py`), laid out in irregular pieces, so its shapes are typical and not a map. The threads are dark matter
  and thin gas, drawn glowing so they can be seen, and only the layer at the distance looked at is brought out.
- **Stars in other galaxies** are drawn from the same statistics as the uncounted ones of ours, laid on that galaxy's disc.
- **Skies of other worlds** use each star's true distance, so figures bend as you travel. The ground at night is drawn
  brighter than an eye would see it. The spot is chosen for its view.
- **The display is a filter.** Stars are dimmed enough to look at, and distances are crossed far
  faster than light.
- **Small worlds and comets** have JPL's orbits and sizes. The color is right, but the ground is simulated, not the real map, and
  odd shapes are simplified. Each comet's famous pass uses its orbit of that time; far from it, places drift by days or weeks.
- **Asteroids** are at their real places but drawn far brighter than they are. An eye would see nothing at all.
- **Sky brightness** is a coarse value per site (dark / rural / suburban / city), not a measured Bortle
  value for the site. Stars dim with airmass when the atmosphere is on.
- **Meteor rates** are rough estimates from IMO's ZHR, radiant altitude and moonlight. Shower
  data covers 2026 and 2027; eclipses cover 2023–2030.
- **Time zones** come from the browser's IANA database for preset sites and geolocation. For typed
  coordinates far from any preset, the zone is approximated from longitude unless you pick one.
- Ephemerides are most reliable between 1700 and 2200; the date picker allows years 1–9999.

- **Weather elsewhere is an educated guess.** Venus's acid, Titan's methane and Jupiter's mushballs have evidence behind them.
  Glass, iron and gem rain are predicted from temperature and chemistry, and diamond rain has only been made in the lab.
- **Collisions** follow a few thousand pieces that attract and push back, not the full physics of rock and gas. Which worlds met is
  known only roughly, and the galaxies round distant mergers are imagined. Gravitational waves are drawn many thousands of times too strong.
- **Running time** counts gravity between planets and star only: no tides, no relativity, and a small star's true masses are often guesses.
- **Nebulae** have real places and sizes, but their shapes are simulated and do not match photographs.

## Credits

Built by Sandeep Shenoy. Sky data, maps and libraries as listed above.
