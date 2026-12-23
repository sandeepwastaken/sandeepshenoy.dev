# Orbitarium

A browser observatory with one zoom. Stand at a real place on Earth at a real moment, look up, and
scroll at anything: the view takes hold of the nearest thing and keeps going, from the whole sky to
the surface of a star, the ground of a planet, the inside of a nebula, or the black hole at the
middle of a galaxy. The same live sky stays behind it the whole way. No photographs of the sky are
used; everything is drawn, from measurements where they exist, and the card says what is simulated.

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
```

### Files

| Path | What it is |
|---|---|
| `src/main.js`, `src/view.js`, `src/overlay.js` | The app, the camera and input, labels and markers |
| `src/skygl.js`, `src/gaia.js`, `src/sketch.js` | The live sky, streamed faint stars, small portraits of deep-sky objects |
| `src/dive.js`, `src/engine.js`, `src/gpu.js` | The far half of the zoom, and the clear canvas it draws on |
| `src/star.js`, `src/convection.js` | Star surfaces: rising, crowding, splitting cells of gas |
| `src/worlds.js`, `src/system.js`, `src/ground.js`, `src/jets.js` | Planets and moons, their orbits, the faces of worlds nobody has mapped, and the blown weather of gas giants |
| `src/hole.js`, `src/lens.js` | Rays followed through curved space, and galaxy clusters that bend light |
| `src/galaxy.js`, `src/cloud.js`, `src/forge.js` | Galaxies, clusters and nebulae, grown on a worker |
| `src/mates.js` | Double and multiple stars: their orbits, and what their companions are like |
| `src/moons.js`, `src/blanets.js`, `src/rings.js` | Moons, planets of black holes, and rings |
| `src/endless.js` | Unlisted stars and black holes, each grown from its number |
| `src/finder.js`, `src/explore.js`, `src/fuzzy.js` | Filters and sliders, the panel that shows them, and search that forgives typos |
| `src/visit.js`, `src/physics.js`, `src/identify.js` | What each object is, its numbers, and looking up faint dots |
| `src/astro.js`, `src/events.js`, `src/catalog.js`, `src/notes.js`, `src/locations.js` | Ephemerides, events, search, notes, sites |

### Using it

Drag (or arrow keys) to look around; scroll, pinch or `+` / `−` to zoom; `/` to search; `T` telescope; `C V S D Z E G A` toggle figures, names, star names, deep
sky, alt/az grid, RA/Dec grid, ground and atmosphere; `N` red night-vision light; `K` play/pause;
`,` `.` step an hour; `[` `]` step a day; `Home` returns to now; `R` resets the view.

Deep links set the starting state, for example
`#t=2024-04-08T18:36Z&loc=leander&target=Sun` or `#t=2026-11-05T05:30Z&az=103&alt=30&fov=98`.
Keys: `t` (ISO time), `loc` (preset id) or `lat`/`lon`, `az`, `alt`, `fov`, `target` (any search
term), `scope=1`, `dive` (0 to 1, how far along the journey).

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
   surveys. None is nearer than 1,000 light-years. A name such as `FS 3JZ9-J6GM` always leads back to the same star.
   Two percent of giant black holes have planets, which theory allows and nobody has seen.
5. **Black holes at galaxy centers** use the measured mass where there is one (Kormendy & Ho 2013
   and later), an estimate where there is not, and none where none was found (M 33, M 110).
6. **Time changes the sky.** Every frame recomputes the Earth's turning and the planets' places.
7. **Night-vision red light** (`N`) tints the whole interface, as at a real telescope.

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
| [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) | 6,488 known planets of 4,877 stars | Public, credit requested |
| [NASA SVS Deep Star Maps](https://svs.gsfc.nasa.gov/4851) | The Milky Way's glow | Credit: NASA/Goddard SVS, Gaia/ESA |
| [Solar System Scope](https://www.solarsystemscope.com/textures/) | Maps of Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Saturn's rings | CC BY 4.0 |
| [USGS Astrogeology](https://astrogeology.usgs.gov/) | Mosaics of Io, Europa, Ganymede, Callisto | Public domain |
| NASA LOLA and MOLA altimetry | Relief of the Moon and Mars | Public domain |
| The Earth project's textures (NASA) | Earth, and the clouds of worlds with weather | See that project |
| [NASA SVS CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) | Moon colour map (LRO WAC based), resized to 4k and 2k | Credit: NASA's Scientific Visualization Studio |
| [NASA GSFC eclipse catalogs](https://eclipse.gsfc.nasa.gov/eclipse.html) | Eclipse dates 2023–2030 and per-eclipse links (all links checked) | NASA public pages |
| IMO Meteor Shower Calendars [2026](https://www.imo.net/files/meteor-shower/cal2026.pdf) and [2027](https://www.imo.net/files/meteor-shower/cal2027.pdf) | Shower peaks, radiants, ZHR | Cited per event |

## Scientific and display limitations

- **Accuracy.** Planet positions are good to about an arcminute or better; the Moon to well under
  its own diameter. Stars use J2000 catalog positions without proper motion (fine for the 2023–2030
  event range). Atmospheric refraction is not applied, so objects near the horizon appear up to
  ~0.6° lower than in reality.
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
  than they are. Rings of other stars' planets are imagined (`src/rings.js`); none is confirmed yet.
- **Gas giants up close** go finer than any map. Past its limit, wisps are simulated along the winds.
- **Other stars' planets** have measured orbits, but how those orbits are turned on the sky is
  usually unknown. Imagined planets are only possible ones.
- **Double stars** move on measured orbits where there are any. Otherwise only their separation is known, and the
  orbit is a guess that fits it. Stars listed as doubles that merely line up by chance cannot always be told apart.
- **The largest stars** have uncertain distances, so uncertain sizes. Stephenson 2-18 has been put anywhere from about
  1,500 to 2,150 Suns wide.
- **The display is a filter.** Stars are dimmed enough to look at, and distances are crossed far
  faster than light.
- **Seeing and shimmer** in telescope mode are simulated from the slider, not measured.
  Magnification assumes a 52° eyepiece.
- **Sky brightness** is a coarse setting (dark / rural / suburban / city), not a measured Bortle
  value for the site. Stars dim with airmass when the atmosphere is on.
- **Meteor rates** are rough estimates from IMO's ZHR, radiant altitude and moonlight. Shower
  data covers 2026 and 2027; eclipses cover 2023–2030.
- **Time zones** come from the browser's IANA database for preset sites and geolocation. For typed
  coordinates far from any preset, the zone is approximated from longitude unless you pick one.
- Ephemerides are most reliable between 1700 and 2200; the date picker allows years 1–9999.

## Credits

Built by Sandeep Shenoy. Sky data, maps and libraries as listed above.
