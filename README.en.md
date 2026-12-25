# Kosmos

[Türkçe](README.md) · **English**

Kosmos is a cinematic 3D universe explorer that runs in the browser. It starts with the night sky seen from Earth's surface and reaches, in one seamless journey, the Solar System, the black hole at the heart of the Milky Way, the galaxies of the Local Group, the Laniakea supercluster and the cosmic web. What you see at every scale comes from real measurements: planet positions from JPL, stars from Hipparcos and Gaia, nebula and galaxy images from Hubble, Webb and ESO, a universe map of more than 300,000 real galaxies. Drop a black hole or a star into the Solar System and watch the outcome with real physics.

![The Milky Way in the galaxy view](docs/screenshots/samanyolu.jpg)

<table>
  <tr>
    <td><img src="docs/screenshots/saturn.jpg" alt="Saturn and its info card"></td>
    <td><img src="docs/screenshots/dunya.jpg" alt="Earth with clouds and city lights at night"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/gunes.jpg" alt="The Sun with sunspots and prominences"></td>
    <td><img src="docs/screenshots/galaktik-hareket.jpg" alt="The planets' helical trails through the Galaxy"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/gokyuzu.jpg" alt="Sky view: Leo, Mars and Jupiter from Saklıkent"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/gokyuzu-su-an.jpg" alt="Venus and Hydra from a lake shore"></td>
    <td><img src="docs/screenshots/kesfet-menusu.jpg" alt="The Explore menu and the Pillars of Creation"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sgr-a-kara-delik.jpg" alt="The Sgr A* black hole, ray-traced lensing"></td>
    <td><img src="docs/screenshots/yaratilis-sutunlari.jpg" alt="The Pillars of Creation within the real sky survey round them"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/andromeda.jpg" alt="Andromeda in the galaxy view"></td>
    <td><img src="docs/screenshots/oyun-alani.jpg" alt="Physics playground: a black hole next to Mars"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/yerel-grup-m31.jpg" alt="Andromeda up close on the universe map"></td>
    <td><img src="docs/screenshots/yerel-grup-m31-3b.jpg" alt="Andromeda's tilted disc from the side"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/yerel-grup-m33.jpg" alt="The Triangulum Galaxy in 3D"></td>
    <td><img src="docs/screenshots/yerel-grup-lmc.jpg" alt="The Large Magellanic Cloud"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/laniakea.jpg" alt="The Laniakea supercluster and the galaxy flow"></td>
    <td><img src="docs/screenshots/kozmik-ag.jpg" alt="The cosmic web, its voids and walls"></td>
  </tr>
</table>

## Scales

The scale path at the bottom is the map of the whole app: **Universe · Cosmic web · Laniakea · Local Group · Milky Way · Solar System · Sky**. Move between scales without a break, with the mouse wheel or along this path; the camera flies from one scale to the next.

### The Scientific tab and measuring
On the object cards of the Solar System, the Milky Way, the Local Group and the universe map.
- **Measured values**: position, distance, parallax, velocity, redshift and mass, with error margins and links to the papers. Values without an error margin say so.
- **Equations**: parallax, Hubble's law, Kepler, Stefan–Boltzmann, the event horizon and others, with the object's own numbers.
- **Status label**: every row is marked *measured*, *calculated* or *illustrative*.
- **Measure from here**: press it and pick a second object; the card shows the distance between them, their angle on the sky and the light travel time.
- **Show on chart**: the object among real measurements: stars on the Hertzsprung–Russell diagram, galaxies on the Hubble diagram, planets on the mass–radius diagram.
- **Another universe**: for distant objects, change H₀ and Ωₘ and see how distance and light travel time change.
- **Download CSV**: the card's values with their sources, as a table.
- **Scale** (View menu): *Cinematic* (enlarged) or *Real* sizes in the Milky Way and beyond.

### Lessons
In the menus of the Solar System, the Milky Way and the universe. Ten lessons from basic to complex, played in the app's own scenes. Every step has an explanation, an equation with the numbers put in, and a question. The student changes a value until it fits real measurements, and compares the number found with the published one.
1. **The distance ladder**: from parallax to Cepheids, Andromeda and the Hubble constant.
2. **Reading light**: the temperature of the Sun, the lines of hydrogen, the kinds of stars and the redshift of 3C 273.
3. **The life of a star**: from Orion to a white dwarf, a supernova and a black hole.
4. **Finding exoplanets**: the wobble of 51 Pegasi and the dimming of HD 189733; mass, size and density of a planet.
5. **Weighing a black hole**: the mass of Sgr A* from the orbit of S2, compared with its shadow.
6. **The rotation of M33**: where the visible matter is not enough, and the mass of the dark halo.
7. **Bullet Cluster collision**: from a gas-dynamics calculation, the shock wave, the mass parting from the gas, and the limit on dark matter colliding with itself.
8. **The expanding universe**: the share of matter and the age of the universe from 1,580 supernovae.
9. **The first sound waves**: the frozen ring of sound, its trace in the galaxies, and its use as a ruler.
10. **Cosmic web**: how ripples grow, a universe with another lumpiness, and the measured growth of the web.

### Sky (planetarium)
The sky that would be visible to the naked eye from anywhere on Earth at a chosen date and time. Open it with **Look at the sky** on Earth's card, or with **Sky** on the scale path.
- **Accurate positions**: the Sun, the Moon and the planets from [astronomy-engine](https://github.com/cosinekitty/astronomy) (VSOP87, ELP, IAU 2006 precession, nutation, aberration, topocentric parallax; about 1 arcminute).
- **Stars**: 41,487 stars to magnitude V = 8 from the HYG v4.1 catalogue, with their proper motions. Zooming in loads about 1.9 million fainter stars to magnitude 11.5 from ESA Gaia DR3; click a star for its distance and temperature. Every named star shows its kind (e.g. Sabik · white main-sequence star).
- **Constellations**: lines, IAU boundaries, Turkish and Latin names, Stellarium's constellation artwork.
- **Atmosphere**: a moonlit sky from Rayleigh, Mie and ozone scattering, eye adaptation, refraction, extinction, twinkling and Bortle-scale light pollution.
- **The Milky Way**: the glow from ESO/S. Brunier's all-sky panorama with its stars removed; nebulae, galaxies and clusters in their places on the sky.
- **Horizon**: real 360° landscape photographs (alpine pasture, forest, mountains, plateau, lake; 4K or 8K depending on the graphics card) in night colours down to the horizon. The place is picked by the height of your location.
- **Projections** (`P`): stereographic (planetarium, 200°), perspective, and a fisheye that shows the whole sky in one circle.
- **Grids**: horizon (alt-az), equatorial, ecliptic, meridian and galactic coordinates.
- **Satellites** (`U`): the ISS, Tiangong and the brightest satellites on CelesTrak's current orbits; they fade as they enter Earth's shadow.
- **Meteors** (`Y`): the major showers streaming from their radiants, on their real activity calendar (ZHR).
- **In the sky now** (`T`): the left list gives the Moon and planets with their direction and height, or when they rise; lists beside it hold constellations, bright stars, deep sky, meteor showers and passing satellites.
- **Constellations** (`C`): the one you look at or point to comes forward with its picture and name; the others rest behind.
- **Observing site**: cities, observatories, latitude/longitude or location permission (the location never leaves the device). The view direction and altitude can also be typed in the settings menu.
- **Other worlds**: the landing sites of Apollo 11, 15 and 17 on the Moon, and of Perseverance (Jezero) and Curiosity (Gale) on Mars. The terrain is elevation measured from orbit; the Sun, the Earth and the stars stand where they are in that place's sky at the chosen moment.

### Solar System
- **Now, in real time**: it opens at the computer's local time and at real speed; planets, moons and small bodies stand in places checked against JPL Horizons. The Milky Way opens in real time too; its speed button turns the orbits faster.
- **A living Sun**: a moving plasma surface, differential rotation, sunspots, the corona, prominences and flares, all from procedural shaders.
- **Realistic planets**: 4K textures, atmospheric scattering; clouds, city lights at night and ocean glint on Earth. Saturn's rings cast a shadow on the planet and the planet on its rings.
- **Real orbits**: planets, moons, dwarf planets and comets placed from JPL data and Kepler elements. Time runs forward, backward and at any speed.
- **Small bodies**: asteroid and Kuiper belts of tens of thousands of rocks (on the GPU), the Trojans, Lagrange points; the comets Halley, Hale-Bopp, 67P, NEOWISE, Swift-Tuttle, Encke, Tempel 1, Wild 2 and Tsuchinshan-ATLAS, with dust and ion tails that grow near the Sun.
- **Asteroids and distant worlds**: Ceres, Vesta, Pallas, Psyche, Eros, Bennu, Ryugu, Arrokoth, Ida and its moon Dactyl; Kamoʻoalewa, Cruithne, 2024 YR4 and Apophis's pass on 13 April 2029; Pluto, Eris, Haumea, Makemake, Sedna, Gonggong, Orcus, Quaoar, Leleākūhonua and FarFarOut.
- **Interstellar visitors**: 'Oumuamua, 2I/Borisov and 3I/ATLAS on JPL's hyperbolic orbits.
- **The heliosphere**: the termination shock and the heliopause, with the points where the Voyagers crossed them.
- **Galactic motion** (`G`): the Solar System moves through the Galaxy at about 248 km/s; the helical trails the planets draw with that motion.
- **Habitable zones** (`B`): from the Kopparapu (2014) model.
- **Spacecraft** (its own place in the left menu, `U`): 103 craft at their real positions from JPL Horizons, from Mariner 2 to Artemis II: round the Earth, the Moon, Venus and Mars, at the Sun and the asteroids, on the way out of the Solar System. Opening the list switches to the true scale and shows them with their trails among the planets' orbits; leaving it brings back the scale and view from before. Choosing a past mission takes the date to its own days. NASA 3D models where they exist, drawn models otherwise (the card says which).
- **Live images**: the target Hubble and Webb are observing right now (Space Telescope Live), the past week's public frames and archive images of the target (MAST); the latest raw frames from Curiosity and Perseverance (NASA/JPL).
- **Info cards**: physical data for every body, a logarithmic comparison with Earth, distance, light travel time and moons.
- **Sky events** (`O`): eclipses, transits, oppositions, conjunctions, Moon phases, seasons and meteor showers; the chosen event plays on its own date at true scale, and the card says whether it can be seen from your place.
- **Around the Earth** (`I`): more than 20 thousand satellites and pieces of debris at their places in orbit; the space station's passes over your place.
- **Asteroid flybys** (`N`): asteroids passing close to the Earth on the path JPL computed, next to the geostationary orbit and the Moon's distance.
- **Space weather** (`V`): NOAA's live Kp index and auroral oval, drawn over the Earth.
- **Interiors** (`L`): the eight planets, the Moon, Europa, Ganymede and Enceladus cut open; the card gives each layer's thickness, its uncertainty and its source.
- **Famous pictures** (`T`): eleven well-known photographs taken from space, laid over the live scene set up from where and when each was taken; drag the line between them to compare photograph and scene.
- **The Earth's past** (`Z`): 540 million years of moving continents play on the globe without a break. Each age gives its temperature, carbon dioxide, length of the day and distance of the Moon; the city you choose is marked where it lay then.
- **Life of the Sun** (`X`): 11.5 billion years from its birth to a white dwarf, with the sizes and brightness of a star model. The red giant swallows Mercury, Venus and the Earth; the habitable belt moves outward; you can also watch it from above the Earth.
- **Sunsets in other skies** (`C`): Earth, the Moon, Mars, Titan, Saturn, Uranus, Pluto, Kepler-16b, TRAPPIST-1e and 55 Cancri e. No sky colour is picked by hand: each is computed in eight wavelengths from the gas and dust of the air and the light of the star.
- **Dive** (`Q`): down into Jupiter with the Galileo probe, to Venus with Venera 13 and to Titan with Huygens, with the Earth for comparison. Pressure and temperature come from measurements; the light is computed through the clouds and the gas, and the falls last about as long as the real ones.

### The Milky Way
- **A volumetric galaxy**: the disc, bar, bulge and dust are a real volume, marched ray by ray on the graphics card; it follows the NASA/JPL-Caltech/ESO/R. Hurt map, and up close threads of dust and star clouds appear. The disc turns by the measured rotation curve: gas and stars near the centre run ahead through the arms, those outside fall behind. The disc's measured S-shaped warp, labelled spiral arms, globular clusters, the Magellanic Clouds built in 3D from their own photographs, and the Sagittarius Dwarf Galaxy.
- **Measured spiral arms** (`L`): from the maser parallaxes of Reid et al. (2019).
- **Neighbouring stars** (`N`): about 620,000 stars with measured distances from Hipparcos and Gaia DR3 at their real 3D positions round the Sun.
- **Large structures** (`V`): the Local Bubble, the Radcliffe Wave, the Gould Belt, the Fermi bubbles, the Smith Cloud, the Sagittarius and Magellanic streams.
- **Left menu and search** (`K` or `/`): 122 destinations in the Milky Way, searchable by name or kind; the search also finds what lies beyond the galaxy and opens it on the universe map.
  - Star-forming regions, star clusters, star systems and their planets, neighbouring stars, variable, runaway and giant stars, the nebulae of dying stars, white and brown dwarfs, neutron stars, black holes and the Galaxy's large structures.
- **Volumetric nebulae and galaxies**: Hubble and Webb images are draped over a relief derived from each object's structure model; from Earth it is exactly the photograph, and as the camera turns to the side it becomes a ray-marched volume built from the same colours and structure model (the far side is modelled, not observed). Round the Milky Way's nebulae, volumetric gas, dust and stars modelled in the photograph's own colours carry on (the card says so); round galaxies, the DSS2 sky survey. Coming closer, the picture sharpens from 1K to 4K to tiles of up to 16K.
- **Wavelengths**: the Crab, Cassiopeia A, the Tarantula and the Pillars of Creation side by side in visible light, infrared and X-rays; the three zoom and move together.
- **Black holes**: Sgr A* and the S stars round it, Cygnus X-1, Gaia BH3; lensing ray-traced through Schwarzschild geodesics, and the photon ring. The gas disc is a volume, different for each hole by how it is fed: Sgr A* dim and thick, TON 618 bright and thin; Cygnus X-1 pulls gas from its companion, and the Gaia black holes have no disc.
- **Stars and exoplanets**: the surface depends on the kind of star (giant, Sun-like, red, white and brown dwarf, hot star). Every exoplanet has its own representative surface derived from its measured radius and temperature; in the system view planets are drawn enlarged, the factor is written on screen, and they shrink to true size as you approach.
- **Constellations in space**: the lines open out to their true distances; from the side you see how far apart the stars of one figure are.
- **Your light sphere**: the stars and planets reached by the light that left on the day you were born, and the wait until the next one.
- **Voyager's map**: the fourteen pulsars of the golden record in space; hear their beats, and work out from them when the map was made.
- **The starship**: a journey to real stars at 1 g; the sky gathers and changes colour as relativity says, and the clocks of ship and Earth drift apart.
- **Stars falling into line** (`D`): 74,717 real neighbouring stars measured by Gaia leave their places in space and line up by colour and light; the Hertzsprung–Russell diagram builds itself before your eyes. Then come the stars the naked eye sees and five clusters from 14 million to 13 billion years: where the main sequence ends tells their age.
- **Falling into a black hole** (`Q`): free fall into Sgr A*, Cygnus X-1 and M87*, through the event horizon and to the very end. Light from every direction is traced back by Schwarzschild's equation: the shadow, the ring of light, a sky that gathers and turns blue. Beyond the horizon the fall into Sgr A* runs at its true speed, 28 seconds.

### The Local Group
- **Up close in 3D**: on the universe map, pick any of the Local Group's 25 photographed members from the left menu; the camera arrives face on, from the angle we see it from Earth, and the galaxy fills the view. A flat photo from afar, it turns into the same 3D system as in the galaxy view as you approach: a relief shaped as a tilted disc, an edge-on disc, a spheroidal dwarf or a deep cloud; soft particles carrying the shape at grazing angles; a picture that sharpens from 1K to 4K.
- **Every known member**: the dwarfs found since 2012 come from the Local Volume Database (Pace 2025); those without a photograph are drawn star by star after their measured size, flattening and light.
- **Measured shapes**: each galaxy's orientation and tilt are measured from the light in its photograph; published inclinations are used for M31, M33, the LMC, NGC 300, NGC 3109 and WLM. NGC 147 and NGC 185 come from the Pan-STARRS survey; DDO 125, DDO 190, NGC 4163, IC 4662 and IC 3104, which have no usable photograph on Wikimedia Commons, are cut from the DESI Legacy Surveys and DSS2.
- **Enlarged galaxies**: from afar the galaxies stand in their true places but are drawn larger (how many times is written on screen); they shrink to true size as you approach.
- **Backdrop**: behind the galaxies, the real galaxies of 2MRS and SDSS, and furthest back the faint galaxies of the Hubble Ultra Deep Field.

### The universe map
- **Real galaxies**: the nearby universe from 2MRS (44,000 galaxies, the whole sky), the distant web from SDSS (260,000 galaxies), WMAP's microwave background map on the outer sphere.
- **Laniakea**: the cosmic web computed from the galaxies is drawn as a volume. Flow lines carry the colour of the centre they end in, and light running along them shows the direction; the Milky Way's own path is white. Click a line for its speed and destination.
- **Layers**: the dark-matter density (`D`), the galaxy flow (`A`), the Laniakea basin (`L`), hot cluster gas (`X`), cosmic voids (`V`); cinematic and scientific looks (`B`).
- **The galaxies of Laniakea** (`C`): the 3,799 galaxies of OpenNGC, each a dot at its real place; click a dot or search a name to fly there. 80 famous ones are built from their photographs or their measured light, the others are drawn after their measured size, tilt and type. The card says what is measured, what is illustrative and where the distance comes from.
- **Gravitational waves**: the 350 mergers measured by LIGO, Virgo and KAGRA; watch the last seconds of two black holes with the light bent round them, and hear them.
- **A future with Andromeda**: the ten billion years ahead of the Milky Way and Andromeda. Every roll of the dice draws another future from within the errors of measurement, and hundreds of thousands of stars are computed under real gravity on the graphics card. Watch from outside or from the Sun's own sky.
- **Explore**: 340 destinations on four scales, each where it belongs (Local Group, Laniakea, cosmic web, observable universe): the Local Group galaxies, nebulae and giant stars in the Magellanic Clouds, near neighbours (M81, M82, Centaurus A), famous galaxies, colliding and peculiar galaxies, supermassive black holes (M31*, M87*, TON 618), clusters and superclusters (Virgo, Coma, Vela, Saraswati, the Ophiuchus outburst), walls and voids (the Sloan Great Wall, Quipu, the Dipole Repeller, the Giant Arc, the Big Ring) and the most distant light (Earendel, MACS0647-JD, Huge-LQG, the CMB Cold Spot).

### Physics playground (`P`)
Add new bodies to the Solar System and watch the outcome with real physics.
- **Bodies**: a black hole, a quasar, a pulsar, a magnetar, a white dwarf, a brown dwarf, a red dwarf, a Sun-like star, a blue giant, a Wolf-Rayet star, planets, a rogue planet, Planet Nine, an interstellar rock; the masses of Sgr A*, M87* and TON 618 in one click.
- **Placement**: click in the scene and drag the velocity arrow, or type the position, velocity and mass in a numeric form.
- **Simulation**: an adaptive-step leapfrog integrator in a Web Worker and a universal-variable Kepler solver for tight orbits. A body's pull and light reach each planet only after d/c.
- **Events**: collisions and mergers, break-up at the Roche limit, tidal stretching, ejection, orbital capture; time slows down by itself at a break-up.
- **Earth panel**: temperature, X-ray dose, tidal force, atmospheric loss and impact energy, computed live.
- **14 scenarios**: a black hole next to Mars, a star passing through the system, what if the Sun vanished, a Moon-sized impact on Earth, TON 618 four light years away, a pulsar in the Kuiper Belt, a binary black hole and more.
- **Time**: speeds from 1 day/s to 100 years/s, jumps of +1, +5 and +100 years, back to the start.

### Camera and interface
- **Click and fly**: smooth zoom-and-pan along a van Wijk–Nuij path.
- **Seamless scale**: zoom with the mouse wheel from kilometres to gigaparsecs.
- **Orbit and free camera** (`M`): orbit the body under the cursor, look round in empty space, pan with the right button; free flight with `W` `A` `S` `D`.
- **Cinematic and true scale**: switch between planet sizes and distances with one click.
- **Other**: search (`/`), layer toggles, adaptive graphics quality (Low, Medium, High, Ultra), a developer panel, touch support.
- **Opening tour**: on the first visit, some 40 seconds past the Sun, the Earth, Saturn and the Milky Way; a click or a key ends it, and the menu plays it again.
- **Sharing and photos** (`J`): any view can be copied as a link, or photographed in 2K or 4K without the interface.

## Setup

Requires [Node.js](https://nodejs.org/) 20.19 or newer.

```bash
npm install
npm run dev
```

Then open `http://localhost:5173` in your browser. A Chromium-based browser with hardware acceleration enabled gives the best results.

### Commands

| Command | Description |
|---|---|
| `npm run build` | Type check and production build (`dist/`) |
| `npm run preview` | Serves the built version locally |
| `npm run typecheck` | TypeScript check only |
| `npm test` | Unit tests (`tests/`) |
| `npm run data` | Downloads the orbital and physical data again from JPL |
| `npm run orbits` | Today's places of moons, small bodies and exoplanets (JPL Horizons, NASA Exoplanet Archive) |
| `npm run textures` | Builds the 4K versions from the source textures |
| `npm run hires` | Cuts the original images of the nebulae and galaxies (up to 16K) into tiles (`public/tiles/`) |
| `npm run context` | Downloads the DSS2 sky survey round the nebulae and galaxies |
| `npm run spacecraft`, `npm run spacecraft:models` | Spacecraft trajectories (JPL Horizons) and NASA 3D models |
| `npm run stars`, `npm run gaia` | The sky view's star catalogue (HYG) and Gaia DR3 faint stars |
| `npm run milkyway`, `npm run conart`, `npm run landscapes` | The Milky Way of the sky, constellation artwork, landscapes |
| `npm run deepsky`, `npm run extragalactic` | Deep-sky and extragalactic object data |
| `npm run universe` | The universe map's galaxy data (2MRS, SDSS) |
| `node scripts/build-galaxy-list.mjs` | The list of Laniakea's galaxies (OpenNGC, Cosmicflows, PHANGS) |
| `node scripts/build-lvdb.mjs` | Local Group dwarfs found since (Local Volume Database) |
| `node scripts/build-localgroup.mjs` | Local Group images: flat photos for afar, 1K/4K full frames for 3D, and the measured shapes |

Raw source files (`assets-src/`) are not in the repository; everything the app needs to run is under `public/`. The scripts under `scripts/` rebuild the sources.

## Language

The interface and all content are in Turkish and English. The language follows the browser; switch it with the **TR · EN** toggle on the top bar, and the choice is remembered. It can also be forced with `?lang=en` or `?lang=tr`.

Texts are written in Turkish in the code and wrapped in `tx('…')`; their English is in the `src/i18n/en.json` dictionary. After adding text, `npm run i18n:todo` lists the untranslated strings, translations go into `scripts/i18n/out/en/*.tsv`, then `npm run i18n:merge` and `npm run i18n:wrap`.

## Shortcuts

| Key | Solar System |
|---|---|
| `←` `→` | Previous, next body |
| `/` or `Ctrl+K` | Search |
| `Space` | Pause, resume time |
| `W` `A` `S` `D`, `R` `F` | Free flight (`Shift` for fast) |
| `M` | Free camera |
| `H` | Overview |
| `Y` `E` `K` | Orbits, labels, belts |
| `G` `B` `U` | Galactic motion, habitable zones, spacecraft |
| `O` `I` `N` `V` `L` | Sky events, around the Earth, asteroid flybys, space weather, interiors |
| `T` `Z` `X` `C` `Q` | Famous pictures, the Earth's past, life of the Sun, sunsets in other skies, dive |
| `J` | Take a photo |
| `P` | Physics playground |

| Key | Milky Way |
|---|---|
| `K` | Search |
| `H` | Overview |
| `Y` `E` | Orbits, labels |
| `L` `V` `N` | Spiral arms, large structures, neighbouring stars |
| `G` `B` | The Sun's path, habitable zones |
| `R` | Go to a random star |

| Key | Universe map |
|---|---|
| `1`–`4` | Local Group, Laniakea, cosmic web, observable universe |
| `D` `A` `L` `X` `V` `G` | Dark matter, flow, Laniakea, hot gas, voids, galaxies |
| `C` | Galaxy catalogue |
| `B` | Scientific look |

| Key | Sky |
|---|---|
| `T` | In the sky now list |
| `L` | Settings panel |
| `P` | Projection |
| `C` `R` `N` `S` `E` | Constellation lines, artwork, names, boundaries, labels |
| `Z` `Q` `K` `M` `W` | Horizon, equatorial, ecliptic, meridian, galactic grids |
| `X` `U` `Y` | Deep sky, satellites, meteors |
| `A` `G` | Atmosphere, ground |

At every scale `M` toggles the free camera, `?` opens help and `Esc` goes one step back.

## Technology

- [Three.js](https://threejs.org/) (WebGL2) and more than 70 custom GLSL shaders
- [postprocessing](https://github.com/pmndrs/postprocessing): bloom, tone mapping, SMAA, the black hole lensing pass
- [GSAP](https://gsap.com/), [Vite](https://vitejs.dev/), TypeScript
- A logarithmic depth buffer and a floating origin for precision at gigaparsec scales; layers in different units (parsecs and megaparsecs) drawn with matched cameras
- Web Workers for the physics simulation and the nebulae's depth models

## License

Copyright © 2026 Abrahamexe. All rights reserved.

The source code is available for reading only; this is not an open-source license. The code, the design and the other original work in this repository may not be copied, modified, used in other projects or distributed without written permission. See the [LICENSE](LICENSE) file for details.

## Sources

The sources of the textures, images and scientific data are listed in [docs/CREDITS.md](docs/CREDITS.md). Planet textures are from [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0); nebula and galaxy images are from NASA, ESA, CSA, ESO and NOIRLab.
