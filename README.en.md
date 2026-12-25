# Kosmos

[Türkçe](README.md) · **English**

Kosmos is a 3D universe explorer that runs in the browser. You look at the night sky from a hill on Earth, then fly without a break to the Solar System, the black hole at the centre of the Milky Way, the neighbouring galaxies, the Laniakea supercluster and the edge of the observable universe.

The places and sizes you see come from measurements: planets from JPL, stars from Hipparcos and Gaia, nebulae from Hubble, Webb and ESO, and a universe map of more than 300,000 real galaxies. Every object's card says what is measured, what is calculated and what is illustrative.

![The Milky Way with its spiral arms named](docs/screenshots/en/galaksi.jpg)

## Contents

- [Getting started](#getting-started)
- [Seven scales](#seven-scales)
- [Solar System](#solar-system) · [its scenes](#scenes-of-the-solar-system)
- [Sky](#sky)
- [Milky Way](#milky-way) · [its scenes](#scenes-of-the-milky-way)
- [Local Group](#local-group)
- [Universe map](#universe-map)
- [Lessons](#lessons)
- [Physics playground](#physics-playground)
- [Measuring and scientific data](#measuring-and-scientific-data)
- [Camera, sharing and language](#camera-sharing-and-language)
- [Shortcuts](#shortcuts)
- [Development](#development)
- [Known limits](#known-limits)
- [License and sources](#license-and-sources)

## Getting started

Requires [Node.js](https://nodejs.org/) 20.19 or newer. With its textures and image tiles, the repository is about 800 MB.

```bash
git clone https://github.com/Abrahamexe/space-education-simulation.git
cd space-education-simulation
npm install
npm run dev
```

Then open `http://localhost:5173`. For the best result use a Chromium-based browser such as Chrome or Edge, with hardware acceleration on. The graphics quality (Low, Medium, High, Ultra) is chosen by your graphics card and can be changed in the menu. It also works on a phone.

On the first visit, a tour of about 40 seconds takes you from the Sun to the Earth, Saturn and the Milky Way. A click or a key ends it.

**Finding your way.** Click an object and the camera flies to it. The wheel zooms, dragging turns the view. The menu on the left lists everything where you are, `/` opens the search, the bar at the bottom changes scale, and `Esc` goes one step back.

## Seven scales

The scale path at the bottom is the map of the whole app. The camera flies from one scale to the next.

| Scale | What you see |
|---|---|
| **Sky** | The night sky from anywhere on Earth on any date; five landing sites on the Moon and Mars |
| **Solar System** | Planets, moons, comets, asteroids and 103 spacecraft |
| **Milky Way** | A volumetric galaxy, about 620,000 neighbouring stars, nebulae, black holes, exoplanets |
| **Local Group** | Andromeda, Triangulum, the Magellanic Clouds and dwarf galaxies |
| **Laniakea** | Our supercluster, the flow of its galaxies and a list of 3,799 of them |
| **Cosmic web** | Walls, filaments and voids |
| **Universe** | The edge of the observable universe and the cosmic microwave background |

## Solar System

The app opens at your computer's time and at real speed. Time can be paused, reversed, run at any speed or moved to a date.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/en/gunes.jpg" alt="The Sun and its info card"><br><sub>The Sun: spots, corona and prominences</sub></td>
    <td width="50%"><img src="docs/screenshots/en/dunya.jpg" alt="The Earth with clouds and an aurora"><br><sub>The Earth: clouds, atmosphere and aurora</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/en/saturn.jpg" alt="Saturn, its rings and moons"><br><sub>Saturn: the planet shades the rings, the rings shade the planet</sub></td>
    <td><img src="docs/screenshots/en/araclar.jpg" alt="The paths of spacecraft among the planets' orbits"><br><sub>The paths of spacecraft, at true scale</sub></td>
  </tr>
</table>

- **The Sun**: a moving plasma surface, rotation that changes with latitude, spots, corona, prominences and flares.
- **Planets and moons**: 4K surface maps up close, 8K on strong graphics cards; atmospheric scattering, city lights and ocean glint on Earth, aurorae.
- **Real orbits**: positions computed from JPL Horizons data and Kepler elements.
- **Small bodies**: the asteroid and Kuiper belts, the Trojans, the Lagrange points; comets such as Halley, Hale-Bopp, 67P and NEOWISE, with tails that grow near the Sun.
- **Distant worlds**: Pluto, Eris, Haumea, Makemake, Sedna, Arrokoth and others.
- **Interstellar visitors**: 'Oumuamua, 2I/Borisov and 3I/ATLAS on their hyperbolic orbits.
- **The heliosphere** (termination shock and heliopause), the **habitable zone** (`B`) and the Solar System's own path through the Galaxy: **galactic motion** (`G`).
- **Cinematic and true scale**: at the start the planets are enlarged so that they can be seen; one click switches to real sizes and distances.

### Spacecraft and the space round the Earth

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/en/voyager.jpg" alt="The Voyager 1 model and its info card"><br><sub>Voyager 1, about 173 AU away</sub></td>
    <td width="50%"><img src="docs/screenshots/en/uydular.jpg" alt="Satellites and debris round the Earth"><br><sub>20,072 satellites, rocket bodies and pieces of debris</sub></td>
  </tr>
</table>

- **103 spacecraft** (`U`): from Mariner 2 to Artemis II, on their paths from JPL Horizons. Choosing a finished mission takes the date to its own days. NASA's 3D models are used where they exist; the others are drawn, and the card says so.
- **Live images**: the target Hubble and Webb are observing now and their latest published frames; the newest raw photographs from Curiosity and Perseverance.
- **Around the Earth** (`I`): satellites and debris at their places in orbit. From afar they are dots; up close, models at their true size. The space station's passes over your place are listed too.

### Scenes of the Solar System

All of them are in the left menu; the letters are their shortcuts.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/en/tutulma.jpg" alt="The Moon's shadow on the Earth in the eclipse of 2 August 2027"><br><sub><b>Sky events</b>: the total solar eclipse of 2 August 2027</sub></td>
    <td width="50%"><img src="docs/screenshots/en/kareler.jpg" alt="Cassini's photograph of Saturn beside the live scene"><br><sub><b>Famous pictures</b>: Cassini's photograph on the left, the live scene on the right</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/en/icyapi.jpg" alt="The Earth cut open to show its layers"><br><sub><b>Interiors</b>: the Earth from crust to inner core</sub></td>
    <td><img src="docs/screenshots/en/pangea.jpg" alt="Pangaea 280 million years ago"><br><sub><b>The Earth's past</b>: Pangaea, 280 million years ago</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/en/gunesomru.jpg" alt="The Sun as a red giant"><br><sub><b>Life of the Sun</b>: the red giant</sub></td>
    <td><img src="docs/screenshots/en/gunbatimi.jpg" alt="A blue sunset on Mars"><br><sub><b>Sunsets in other skies</b>: Mars</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/en/dalis.jpg" alt="Descending into the clouds of Jupiter"><br><sub><b>Dive</b>: the clouds of Jupiter on the path of the Galileo probe</sub></td>
  </tr>
</table>

| Scene | Key | What it does |
|---|---|---|
| **Sky events** | `O` | Eclipses, transits, conjunctions, Moon phases and meteor showers; the chosen event plays on its own date at true scale, and the card says whether it can be seen from your place. |
| **Asteroid flybys** | `N` | Asteroids passing close to the Earth on the path JPL computed, compared with the geostationary orbit and the Moon's distance. |
| **Space weather** | `V` | NOAA's live Kp index and auroral oval. |
| **Interiors** | `L` | The eight planets, the Moon, Europa, Ganymede and Enceladus cut open, with each layer's thickness, uncertainty and source. |
| **Famous pictures** | `T` | Eleven photographs taken from space, compared with the scene set up from where and when each was taken. |
| **The Earth's past** | `Z` | The continents over 540 million years; each age's temperature, carbon dioxide and length of day, and where your city lay then. |
| **Life of the Sun** | `X` | 11.5 billion years from birth to white dwarf, with the sizes and brightness of a star model. |
| **Sunsets in other skies** | `C` | Ten worlds from the Earth to 55 Cancri e. The sky's colour is computed in eight wavelengths from what the air holds and the light of the star. |
| **Dive** | `Q` | Down to Jupiter with Galileo, to Venus with Venera 13 and to Titan with Huygens, with the Earth for comparison. |

## Sky

The sky as seen from any place on Earth, on any date and at any time.

![An August night from Saklıkent: the Milky Way, Sagittarius and Scorpius](docs/screenshots/en/gokyuzu.jpg)

- **Positions**: the Sun, the Moon and the planets from [astronomy-engine](https://github.com/cosinekitty/astronomy), accurate to about 1 arcminute.
- **Stars**: 41,487 stars down to magnitude 8; zooming in loads about 1.9 million more from Gaia DR3, down to magnitude 11.5.
- **Constellations**: lines, official boundaries, names and artwork; the one you look at comes forward.
- **Air**: moonlight, twilight, refraction, twinkling, and light pollution on the Bortle scale.
- **Horizon**: real 360° photographs of an alpine pasture, a forest, mountains, a plateau and a lake shore.
- **Moving things**: the ISS, Tiangong and bright satellites on current orbits; meteor showers on their own calendar.
- **View**: three projections, five coordinate grids, nebulae and galaxies. If you allow your location, it never leaves the device.
- **Other worlds**: the landing sites of Apollo 11, 15 and 17 on the Moon, and of Perseverance and Curiosity on Mars. The terrain is elevation measured from orbit.

![The view from Jezero Crater on Mars](docs/screenshots/en/jezero.jpg)

## Milky Way

The disc, the bar and the dust of the Galaxy are a volume traced ray by ray on the graphics card. It turns by the measured rotation curve: the inner stars run ahead of the outer ones.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/en/sgra.jpg" alt="The black hole Sgr A* and the light bent round it"><br><sub>Sgr A*: the bending of light is computed from the black hole equation</sub></td>
    <td width="50%"><img src="docs/screenshots/en/sutunlar.jpg" alt="The Pillars of Creation"><br><sub>The Pillars of Creation (Webb, 2022)</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/en/orion.jpg" alt="The Orion Nebula"><br><sub>The Orion Nebula</sub></td>
    <td><img src="docs/screenshots/en/trappist.jpg" alt="The TRAPPIST-1 planetary system"><br><sub>TRAPPIST-1 and its seven planets</sub></td>
  </tr>
</table>

- **122 chosen destinations**: star-forming regions, clusters, planetary systems, giant and variable stars, white dwarfs, pulsars, black holes and large structures. The full catalogue at the end of each heading opens about 15,000 objects with measured distances (`C` shows them on the map).
- **Neighbouring stars** (`N`): about 620,000 stars from Hipparcos and Gaia DR3 at their real 3D places.
- **Spiral arms** (`L`): from the measurements of Reid et al. (2019). **Large structures** (`V`): the Local Bubble, the Radcliffe Wave, the Fermi bubbles, stellar streams.
- **Nebulae**: from the Earth's side they are the photograph itself; as you turn, they become a volume built from the same colours. The far side is a model, not an observation. Large pictures sharpen up to 16K as you approach.
- **Wavelengths**: the Crab, Cassiopeia A, the Tarantula and the Pillars of Creation side by side in visible light, infrared and X-rays.
- **Black holes**: each gas disc differs by how the hole is fed; Cygnus X-1 pulls gas from its companion, and the Gaia black holes have no disc.
- **Exoplanets**: their surfaces are illustrative, derived from the measured size and temperature.

### Scenes of the Milky Way

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/en/takimyildiz.jpg" alt="The stars of Orion and their distances"><br><sub><b>Constellations</b>: Orion, with the distances of its stars</sub></td>
    <td width="50%"><img src="docs/screenshots/en/isikkuren.jpg" alt="The sphere of light spreading since Gagarin's flight"><br><sub><b>Your light sphere</b>: how far has the light of Gagarin's day gone?</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/en/plak.jpg" alt="The pulsar map of the Voyager record in space"><br><sub><b>Voyager's map</b>: the fourteen pulsars of the plaque</sub></td>
    <td><img src="docs/screenshots/en/gemi.jpg" alt="The sky seen from a ship close to the speed of light"><br><sub><b>Starship</b>: close to the speed of light the sky gathers ahead</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/en/hr.jpg" alt="A Hertzsprung–Russell diagram built from 74,717 stars"><br><sub><b>Stars falling into line</b>: 74,717 real stars</sub></td>
    <td><img src="docs/screenshots/en/dusus.jpg" alt="The shadow and the gas disc seen while falling into Sgr A*"><br><sub><b>Falling into a black hole</b>: above the disc of Sgr A*</sub></td>
  </tr>
</table>

- **Constellations in space**: the lines of all 88 open out to their true distances. The view from the side shows how far apart the stars are; the time slider shows how the figures change over 200,000 years. Click a star in the list to go to it.
- **Your light sphere**: the stars and planets reached by the light that left on the day you were born, and the wait until the next one.
- **Voyager's map**: hear the beats of the pulsars, and work out from them when the map was made.
- **Starship**: a journey to real stars at 1 g. Relativity gathers the sky and changes its colour, and the ship's clock parts from the Earth's.
- **Stars falling into line** (`D`): the stars leave their places in space and build the Hertzsprung–Russell diagram; five clusters then show how age is read from it.
- **Falling into a black hole** (`Q`): free fall into Sgr A*, Cygnus X-1 and M87*, through the event horizon. Light from every direction is traced back by Schwarzschild's equation.

## Local Group

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/en/yerelgrup.jpg" alt="The galaxies of the Local Group"><br><sub>The Local Group: true places, enlarged galaxies</sub></td>
    <td width="50%"><img src="docs/screenshots/en/m31.jpg" alt="The Andromeda galaxy up close"><br><sub>Andromeda (M31)</sub></td>
  </tr>
</table>

- **Members**: 172 galaxies, including the dwarfs found in recent years. Those without a photograph are drawn star by star after their measured size, flattening and light.
- **3D up close**: as you approach, the photograph turns into a disc with the galaxy's measured tilt, or into a round cloud.
- **Enlargement**: from afar the galaxies are drawn larger, and the screen says how many times; they shrink to true size as you approach.

![Andromeda and the Milky Way drawing near each other](docs/screenshots/en/gelecek.jpg)

**A future with Andromeda**: the ten billion years ahead of the two galaxies. It is not certain that they will collide; every roll of the dice draws another future from within the errors of measurement, and hundreds of thousands of stars are moved by gravity.

**First light**: from the bright fog 100 thousand years after the Big Bang to the first stars and today’s cosmic web, on a single line of time.

## Universe map

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/en/laniakea.jpg" alt="The Laniakea supercluster and the flow of galaxies"><br><sub>Laniakea and the flow of its galaxies</sub></td>
    <td width="50%"><img src="docs/screenshots/en/ag.jpg" alt="The cosmic web"><br><sub>The cosmic web: every dot is a galaxy</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/en/evren.jpg" alt="The sphere of the cosmic microwave background"><br><sub>The edge of the observable universe: the microwave background</sub></td>
    <td><img src="docs/screenshots/en/dalgalar.jpg" alt="GW150914: two black holes about to merge"><br><sub>GW150914: the first gravitational wave ever measured</sub></td>
  </tr>
</table>

- **Galaxies**: 44,000 nearby ones from 2MRS and 260,000 in the distant web from SDSS, all real; WMAP's microwave map on the outer sphere.
- **Laniakea**: the flow lines show where galaxies are drawn and carry the colour of the centre they end in. The Milky Way's own path is white.
- **Layers**: dark matter (`D`), flow (`A`), the border of Laniakea (`L`), hot gas (`X`), voids (`V`), galaxies (`G`); a cinematic or a scientific look (`B`).
- **A list of 3,799 galaxies** (`C`): from OpenNGC, each at its real place. Those without a photograph are drawn from their measured size, tilt and type, and the card says so.
- **340 destinations**: famous and colliding galaxies, supermassive black holes, clusters, walls, voids and the most distant light.
- **Gravitational waves**: the 350 mergers measured by LIGO, Virgo and KAGRA; watch their last seconds and hear them.

## Lessons

Under the **Lessons** button in the top line. Ten lessons go from basic to complex. Each step has a short explanation, an equation with the numbers put in, and a question; the student changes a value until it fits real measurements, then compares the result with the published one.

![The Bullet Cluster lesson: hot gas and dark matter parting](docs/screenshots/en/ders.jpg)

| | Lesson | Subject |
|---|---|---|
| 1 | **The distance ladder** | From parallax to Cepheids, Andromeda and the Hubble constant |
| 2 | **Reading light** | The Sun's temperature, the lines of hydrogen, kinds of stars, the redshift of 3C 273 |
| 3 | **The life of a star** | From Orion to a white dwarf, a supernova and a black hole |
| 4 | **Finding exoplanets** | The wobble of 51 Pegasi and the dimming of HD 189733 |
| 5 | **Weighing a black hole** | The mass of Sgr A* from the orbit of the star S2 |
| 6 | **The rotation of M33** | Where visible matter is not enough, and the dark halo |
| 7 | **Bullet Cluster collision** | Mass parting from gas, and the limit it sets on dark matter |
| 8 | **The expanding universe** | The contents and the age of the universe from 1,580 supernovae |
| 9 | **The first sound waves** | The frozen ring of sound and its use as a ruler |
| 10 | **Cosmic web** | How ripples grow, and the measured growth of the web |

## Physics playground

Opens with `P`. Put a new body into the Solar System and watch what physics does.

![The playground: a star passing through the Solar System disturbs the orbits](docs/screenshots/en/oyun-alani.jpg)

- **Bodies**: a black hole, a quasar, a pulsar, a magnetar, white, brown and red dwarfs, a blue giant, a Wolf-Rayet star, planets and an interstellar rock. Place them by clicking and dragging the velocity arrow, or by typing numbers.
- **Simulation**: an adaptive-step leapfrog solver. A body's pull and light reach the planets at the speed of light.
- **Events**: collisions, mergers, break-up at the Roche limit, tidal stretching, ejection from the system.
- **Earth panel**: temperature, X-ray dose, tidal force and loss of atmosphere, computed live.
- **14 ready scenarios**: a black hole next to Mars, a star passing through the system, the Sun vanishing, TON 618 four light-years away and more.

## Measuring and scientific data

In the **Scientific** tab of the object cards:

- **Measured values**, with their error margins and links to the papers. If the error is not known, the card says so.
- **Equations** with the object's own numbers: parallax, Hubble's law, Kepler, Stefan–Boltzmann, the event horizon.
- A label on every row: **measured**, **calculated** or **illustrative**.
- **Measure from here**: the distance between two objects, their angle on the sky and the light travel time.
- **Show on chart**: the object's place on the Hertzsprung–Russell, Hubble or mass–radius diagram.
- **Another universe**: how does the distance change with H₀ and Ωₘ?
- **Download CSV**: the card's values with their sources.

### Where the data comes from

| Subject | Source |
|---|---|
| Orbits of planets, moons, small bodies and spacecraft | NASA/JPL Horizons, JPL SBDB |
| Planet surfaces | Solar System Scope, NASA, USGS |
| Stars | HYG v4.1 (Hipparcos), ESA Gaia DR3 |
| Exoplanets | NASA Exoplanet Archive and papers |
| Images of nebulae and galaxies | NASA, ESA, CSA, ESO, NOIRLab, Pan-STARRS, DESI Legacy Surveys, DSS2 |
| Galaxies and the universe map | 2MRS, SDSS, Cosmicflows-4, OpenNGC, Local Volume Database, WMAP |
| Gravitational waves | LIGO, Virgo, KAGRA |
| Satellites and space weather | CelesTrak, NOAA |

All sources and their licenses: [docs/CREDITS.md](docs/CREDITS.md) (in Turkish).

## Camera, sharing and language

- **Free camera** (`M`): move without being tied to an object; fly with `W` `A` `S` `D`.
- **Sharing**: any view can be copied as a link. Whoever opens it sees the same place on the same date.
- **Photo** (`J`): a 2K or 4K picture without the interface.
- **Language**: Turkish and English. It follows the browser and can be changed in the menu; `?lang=en` or `?lang=tr` forces it.

## Shortcuts

In every view: `/` search, `?` help, `M` free camera, `Esc` back.

<details>
<summary><b>Solar System</b></summary>

| Key | Action |
|---|---|
| `←` `→` | Previous, next body |
| `Space` | Pause, resume time |
| `W` `A` `S` `D`, `R` `F` | Free flight (`Shift` for fast) |
| `H` | Overview |
| `Y` `E` `K` | Orbits, labels, belts |
| `G` `B` `U` | Galactic motion, habitable zones, spacecraft |
| `O` `I` `N` `V` `L` | Sky events, around the Earth, asteroid flybys, space weather, interiors |
| `T` `Z` `X` `C` `Q` | Famous pictures, the Earth's past, life of the Sun, sunsets, dive |
| `J` | Photo |
| `P` | Physics playground |

</details>

<details>
<summary><b>Milky Way</b></summary>

| Key | Action |
|---|---|
| `K` | Search |
| `H` | Overview |
| `Space` | Pause, resume time |
| `Y` `E` | Orbits, labels |
| `L` `V` `N` | Spiral arms, large structures, neighbouring stars |
| `C` | Catalogue objects |
| `G` `B` | The Sun's path, habitable zones |
| `D` `Q` | Stars falling into line, falling into a black hole |
| `R` | Go to a random star |

</details>

<details>
<summary><b>Universe map</b></summary>

| Key | Action |
|---|---|
| `1`–`4` | Local Group, Laniakea, cosmic web, observable universe |
| `D` `A` `L` `X` `V` `G` | Dark matter, flow, Laniakea, hot gas, voids, galaxies |
| `C` | Galaxy list |
| `E` | Labels |
| `B` | Scientific look |

</details>

<details>
<summary><b>Sky</b></summary>

| Key | Action |
|---|---|
| `T` | Left list |
| `L` | Settings panel |
| `P` | Projection |
| `C` `R` `N` `S` `E` | Constellation lines, artwork, names, boundaries, labels |
| `Z` `Q` `K` `M` `W` | Horizon, equatorial, ecliptic, meridian, galactic grids |
| `X` `U` `Y` | Deep sky, satellites, meteors |
| `A` `G` | Atmosphere, ground |

</details>

## Development

### Technology

- [Three.js](https://threejs.org/) (WebGL2), TypeScript and [Vite](https://vitejs.dev/); more than 100 custom GLSL shader files.
- [postprocessing](https://github.com/pmndrs/postprocessing) (bloom, tone mapping, anti-aliasing) and [GSAP](https://gsap.com/).
- A logarithmic depth buffer, a floating origin and matched cameras in different units, for precision from kilometres to gigaparsecs.
- The physics simulation and the nebula models run in Web Workers.

### Folders

| Folder | Contents |
|---|---|
| `src/bodies`, `src/spacecraft` | Solar System bodies and spacecraft |
| `src/surface` | The sky view |
| `src/galaxy` | The Milky Way |
| `src/localgroup`, `src/universe` | The Local Group and the universe map |
| `src/playground`, `src/physics` | The playground and its physics |
| `src/ui` | Interface, scenes (`shows`) and lessons (`lessons`) |
| `src/shaders` | GLSL code |
| `src/i18n` | Translation |
| `scripts` | Scripts that prepare data and images |
| `tests` | Unit tests and the interface inventory |

### Commands

| Command | Description |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type check and production build (`dist/`) |
| `npm run preview` | Serves the built version locally |
| `npm run typecheck` | TypeScript check only |
| `npm test` | Unit tests |
| `npm run i18n:missing` | Texts without an English version |

<details>
<summary><b>Commands that rebuild the data</b></summary>

Everything the app needs is ready under `public/`; these only renew the sources. Raw files (`assets-src/`) are not in the repository.

| Command | Description |
|---|---|
| `npm run data` | Orbital and physical data (JPL) |
| `npm run orbits` | Today's places of moons, small bodies and exoplanets |
| `npm run textures` | 4K planet textures |
| `npm run planets:fetch`, `npm run planets:build` | Maps of moons and dwarf planets |
| `npm run spacecraft`, `npm run spacecraft:models` | Spacecraft paths and NASA models |
| `npm run stars`, `npm run gaia` | The stars of the sky view (HYG, Gaia DR3) |
| `npm run milkyway`, `npm run conart`, `npm run landscapes` | The Milky Way of the sky, constellation artwork, landscapes |
| `npm run deepsky`, `npm run extragalactic`, `npm run context` | Images of nebulae and galaxies |
| `npm run hires` | Cuts images of up to 16K into tiles |
| `npm run universe` | The universe map (2MRS, SDSS) |
| `node scripts/build-localgroup.mjs`, `node scripts/build-lvdb.mjs` | Images and dwarfs of the Local Group |
| `node scripts/build-galaxy-list.mjs` | The list of Laniakea's galaxies |

</details>

### Adding text

Texts are written in Turkish in the code and wrapped in `tx('…')`; their English goes into the `src/i18n/en.json` dictionary. `npm run i18n:missing` lists what is left out.

## Known limits

- **Live data** (space weather, current satellite orbits, telescope and rover images) needs the internet. The live observations of Hubble and Webb come through the Vite server; if the `dist/` folder is put on a plain file server, that part does not work.
- **The far sides of nebulae and galaxies** cannot be observed; they come from a model.
- **The surfaces of exoplanets** are illustrative.
- **The sizes of satellites and rocket bodies** are approximate.
- **The distances of far stars** can be uncertain by tens of percent, which also affects the 3D shape of the constellations.

## License and sources

Copyright © 2026 Abrahamexe. All rights reserved.

The source code is available for reading only; this is not an open-source license. The code, the design and the other original work in this repository may not be copied, modified, used in other projects or distributed without written permission. Details: [LICENSE](LICENSE).

The sources of the textures, images and scientific data, each with its own license, are in [docs/CREDITS.md](docs/CREDITS.md).
