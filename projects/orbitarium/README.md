# Orbitarium

A browser observatory. Stand at a real place on Earth at a real moment, look up, find a target,
zoom from the naked-eye sky into survey photographs, and travel in time to eclipses, meteor
showers and planetary oppositions, with every image and number labelled by its source.

Live at `/projects/orbitarium/` on the portfolio site.

## Run and deploy

It is a static site with no build step, no backend and no API keys.

```sh
# from the portfolio root
python3 -m http.server 8765
# open http://localhost:8765/projects/orbitarium/
```

Deploy by uploading the `projects/orbitarium/` folder as-is (the portfolio's Apache host serves
it like the other projects). Survey imagery and the Aladin Lite viewer load from public CDNs at
run time; everything else is bundled.

Regenerate the star catalog (only needed to change catalog content):

```sh
node tools/build-data.mjs   # fetches the pinned d3-celestial data release, writes data/sky.json
```

### Files

| Path | What it is |
|---|---|
| `index.html`, `styles.css` | The instrument UI |
| `src/astro.js` | Frames, ephemerides, rise/set, time zones (wraps Astronomy Engine) |
| `src/view.js` | Alt/az camera, stereographic projection, pointer/pinch/wheel input |
| `src/skygl.js` | WebGL2 sky: atmosphere, Milky Way, ground, stars, Moon and planets |
| `src/overlay.js` | Grids, constellation figures, labels, horizon, markers, picking |
| `src/imagery.js` | Aladin Lite + HiPS surveys, mirror selection, camera sync |
| `src/events.js` | Event catalog and local-visibility calculations |
| `src/catalog.js`, `src/notes.js`, `src/locations.js` | Search index, short object notes, sites |
| `data/sky.json` | Bundled catalog (5,044 stars, 89 figures, 132 deep-sky objects, Milky Way outline) |
| `assets/moon-lroc-{2k,4k}.jpg` | NASA SVS Moon colour map, resized |
| `vendor/astronomy-2.1.19.min.js` | Astronomy Engine, vendored |

### Using it

Drag (or arrow keys) to look around; scroll, pinch or `+` / `−` to zoom; double-click to zoom to
a point; `/` to search; `T` telescope; `C V S D Z E G A` toggle figures, names, star names, deep
sky, alt/az grid, RA/Dec grid, ground and atmosphere; `N` red night-vision light; `K` play/pause;
`,` `.` step an hour; `[` `]` step a day; `Home` returns to now; `R` resets the view.

Deep links set the starting state, for example
`#t=2024-04-08T18:36Z&loc=leander&target=Sun` or `#t=2026-11-05T05:30Z&az=103&alt=30&fov=98`.
Keys: `t` (ISO time), `loc` (preset id) or `lat`/`lon`, `az`, `alt`, `fov`, `target` (any search
term), `scope=1`, `img=auto|always|off`.

## Product and design rationale

Research before building (primary documentation):

- **Stellarium** ([user guide](https://stellarium.org/)) sets the planetarium fundamentals this
  follows: an alt/az view from a chosen location and time, constellation figures and names, star
  labels, grids, ground and atmosphere toggles, a time rate control, and an ocular view.
  Orbitarium adopts the stereographic projection Stellarium uses by default, which keeps
  constellation shapes undistorted across wide fields.
- **Aladin Lite v3** ([API docs](https://aladin.cds.unistra.fr/AladinLite/doc/API/), CDS) and the
  **HiPS** standard ([IVOA HiPS 1.0](https://www.ivoa.net/documents/HiPS/)) provide progressive,
  tiled all-sky survey imagery whose native resolution is published with each survey
  (`hips_pixel_scale`). Orbitarium uses that number to stop zooming at the real resolution.
- **WorldWide Telescope** inspired the wavelength switcher: the same patch of sky in optical,
  H-alpha, infrared, radio and gamma rays, each labelled with band, wavelength and epoch.
- **SpaceEngine** set the bar for continuous travel across scales and for lighting and atmosphere
  that change believably with the Sun's position. Orbitarium keeps that feel within one honest
  frame (the observer's sky) rather than claiming a simulated universe.

Design inputs: the Impeccable skill set the direction (an observatory's instrument panel over a
live planetarium, recorded in `PRODUCT.md` and `DESIGN.md`). Collect UI was searched for
planetarium, sky, telescope, map, search, timeline, liquid-glass and data-detail patterns; the
useful matches were a scrubbable earth timeline (`range-slider`), command-bar search modals and a
liquid-glass detail sheet. shadcn/ui's `command`, `slider`, `drawer` and `toggle-group`, Magic UI's
dock, and UI-Layouts' range slider were reviewed for interaction patterns (combobox keyboard
model, bottom sheet on phones, segmented toggles, tick-marked scales). No component library is
used; those patterns were rebuilt in vanilla HTML/CSS in the instrument style. No reference
imagery was copied.

The resulting decisions:

1. **The sky is the canvas.** Instruments are small, dark and sit at the edges; glass only on
   floating controls, never over the centre of the sky.
2. **Catalog first, imagery on top.** The naked-eye sky is rendered from star catalogs so it
   always works (including offline and when survey servers are down). As you zoom past ~30° the
   catalog points cross-fade into survey photographs, which carry the detail from there down.
3. **Stop at the real resolution.** Each survey's native pixel scale, the Moon texture's texel
   size, and a schematic limit for planets set the narrowest field. A message explains the limit
   instead of upscaling.
4. **Time changes the sky.** Every frame recomputes the Earth-rotation/precession matrix and,
   when needed, the Sun, Moon and planets; event selection jumps the clock and the view.
5. **Visibility is local.** Eclipse and shower visibility is calculated for the chosen site, not
   inferred from a global date.
6. **Night-vision red light** (`N`) tints the whole interface red, as at a real telescope.
7. **No sound.** Nothing about the experience needed it, so none was added.

## Data and image sources

| Source | Used for | Terms |
|---|---|---|
| [Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy) (Don Cross) | Sun, Moon, planet positions (VSOP87 / ELP-based), precession, rise/set, eclipses, Jupiter's moons, rotation axes, constellation lookup | MIT, vendored |
| [d3-celestial 0.7.35 data](https://github.com/ofrohn/d3-celestial) (Olaf Frohn) | Star positions and magnitudes (XHIP, Anderson & Francis 2012, VizieR V/137D), IAU constellation figures, Messier (SEDS) and SAC deep-sky data, Milky Way Outline Catalog (J. R. Vieira) | BSD-3-Clause |
| [Aladin Lite 3.8.2](https://aladin.cds.unistra.fr/AladinLite/) (CDS, Strasbourg) | HiPS imagery renderer | LGPL-3.0, loaded unmodified from jsDelivr |
| HiPS surveys via [ESA ESASky](https://sky.esa.int/) mirror, CDS by ID as fallback | DSS2 colour (STScI/NASA), SDSS DR9, Finkbeiner H-α, 2MASS, AllWISE, IRAS/IRIS, Haslam 408 MHz, Fermi LAT | Credit lines shown in the app and in `src/imagery.js` |
| [NASA SVS CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) | Moon colour map (LRO WAC based), resized to 4k and 2k | Credit: NASA's Scientific Visualization Studio |
| [NASA GSFC eclipse catalogs](https://eclipse.gsfc.nasa.gov/eclipse.html) | Eclipse dates 2023–2030 and per-eclipse links (all links checked) | NASA public pages |
| IMO Meteor Shower Calendars [2026](https://www.imo.net/files/meteor-shower/cal2026.pdf) and [2027](https://www.imo.net/files/meteor-shower/cal2027.pdf) | Shower peaks, radiants, ZHR | Cited per event |

Endpoint notes: the CDS Strasbourg servers were unreachable from the development network during
the build, so every survey has a verified ESA ESASky URL first (CORS-enabled) and falls back to
its CDS identifier, resolved by Aladin through the CDS MocServer. The chosen mirror is remembered
for the session so public services are not probed repeatedly.

The Earth project's textures were reviewed but not reused: nothing in this view looks down at
Earth, and the ground here is deliberately a plain, labelled silhouette.

## Scientific and display limitations

- **Accuracy.** Planet positions are good to about an arcminute or better; the Moon to well under
  its own diameter. Stars use J2000 catalog positions without proper motion (fine for the 2023–2030
  event range). Atmospheric refraction is not applied, so objects near the horizon appear up to
  ~0.6° lower than in reality.
- **Rendered, not photographed.** The wide-field sky (stars, Milky Way glow, twilight, ground
  silhouette) is a rendering from catalogs and a simple sky-brightness model. The Moon is the LRO
  colour mosaic lit and oriented with the IAU rotation model, including phase, libration and
  earthshine, not a telescope image. Planet disks are schematic at true size, phase and
  orientation, with illustrative banding; Saturn's ring tilt is computed. The corona glow during
  totality is illustrative.
- **Survey imagery** shows the sky as it was when each survey was taken (dates shown), so it
  contains no planets or Moon. DSS plates have visible plate-to-plate brightness steps at wide
  fields. Imagery needs a network connection.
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

Built by Sandeep Shenoy. Sky data, imagery and libraries as listed above. "DSS" imagery: the
Digitized Sky Surveys were produced at the Space Telescope Science Institute under U.S.
Government grant NAG W-2166.
