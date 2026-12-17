# Kosmos

[Türkçe](README.md) · **English**

A cinematic 3D universe explorer that runs in the browser. Start by looking up at the night sky from anywhere on Earth, then travel without a break to the planets, the black hole at the heart of the Milky Way, the Local Group and the cosmic web. Drop a black hole, a pulsar or a star into the Solar System and watch what happens with real physics. Everything is built on real data, and every view is meant to look like a documentary, not a toy.

![The Milky Way](docs/screenshots/samanyolu.jpg)

<table>
  <tr>
    <td><img src="docs/screenshots/saturn.jpg" alt="Saturn and its info card"></td>
    <td><img src="docs/screenshots/dunya.jpg" alt="Earth"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sgr-a-kara-delik.jpg" alt="The Sgr A* black hole"></td>
    <td><img src="docs/screenshots/yaratilis-sutunlari.jpg" alt="The Pillars of Creation"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/gunes.jpg" alt="The Sun"></td>
    <td><img src="docs/screenshots/andromeda.jpg" alt="The Andromeda Galaxy"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/gokyuzu.jpg" alt="Sky view: the Milky Way and the constellations"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/kozmik-ag.jpg" alt="The cosmic web and its voids"></td>
    <td><img src="docs/screenshots/yerel-grup.jpg" alt="Local Group evidence"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/yerel-grup-m31.jpg" alt="Local Group: Andromeda up close, face on"></td>
    <td><img src="docs/screenshots/yerel-grup-m31-3b.jpg" alt="Local Group: Andromeda's tilted disc from the side"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/yerel-grup-m33.jpg" alt="Local Group: the Triangulum Galaxy in 3D"></td>
    <td><img src="docs/screenshots/yerel-grup-lmc.jpg" alt="Local Group: the Large Magellanic Cloud"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/galaktik-hareket.jpg" alt="Galactic motion trails"></td>
    <td><img src="docs/screenshots/oyun-alani.jpg" alt="Physics playground"></td>
  </tr>
</table>

## Highlights

### Sky view (planetarium)
The night sky at the simulation's moment from any place on Earth: pick a location and a date, and see the stars and planets that would be visible to the naked eye from there. Whatever the hour, the sky is drawn as at night (the Sun's light is left out). Open it with the **Look at the sky** button on Earth's card, or with **Sky** on the scale path at the bottom.
- **Accurate positions**: the Sun, the Moon and the planets come from [astronomy-engine](https://github.com/cosinekitty/astronomy) (VSOP87, ELP, IAU 2006 precession, nutation, aberration, topocentric parallax; about 1 arcminute).
- **Stars**: 41,487 stars down to magnitude V = 8 from the HYG v4.1 catalogue, with their proper motions; as you zoom in, about 1.9 million fainter stars down to magnitude 11.5 from ESA Gaia DR3 (click one for its distance and temperature). Constellation lines, IAU boundaries and names (Turkish and Latin). Every named star says what kind of star it is (e.g. Betelgeuse · red supergiant); the planets and the Moon have their own colour and are labelled with their brightness.
- **Atmosphere**: a moonlit sky (Rayleigh, Mie and ozone scattering), eye adaptation, refraction, extinction, twinkling and Bortle light pollution.
- **True apparent sizes**: the Moon and the planets are oriented by the IAU rotation models, with their phases and librations.
- **The Milky Way**: the glow from ESO/S. Brunier's all-sky panorama with its stars taken out. Nebulae, galaxies and clusters sit in their places on the sky.
- **Horizon**: hills, forests or city skylines with lit windows depending on light pollution, and the light domes of distant cities. Or real 360° landscape photos (meadow, forest, mountain, lake) lit by the night sky.
- **Projection** (`P`): stereographic (planetarium, 200°), perspective, or a fisheye that shows the whole sky in one circle.
- **Constellation figures** (`R`): Stellarium's constellation artwork fitted to its stars.
- **Satellites** (`U`): the ISS, Tiangong and the brightest satellites on CelesTrak's current orbits; they fade out as they enter Earth's shadow.
- **Meteors** (`Y`): the major meteor showers stream from their radiants on their real activity calendar (ZHR).
- **In the sky now** (`T`): the Moon's phase and rise, which planets are up and where to look, the constellations high in the sky, the brightest stars.
- **Observing site**: cities, observatories, latitude/longitude or location permission (the location never leaves the device).

### Solar System
- **A living Sun**: a moving plasma surface, differential rotation, sunspots, the corona, prominences and flares, all made with procedural shaders.
- **Realistic planets**: 4K textures, atmospheric scattering, and on Earth clouds, city lights at night and ocean glint.
- **Shadows**: Saturn's rings cast a shadow on the planet and the planet on its rings; moon shadows are to scale.
- **Real orbits**: planets, moons, dwarf planets and comets are placed from JPL data and Kepler elements. Time runs forward, backward and at any speed.
- **Asteroid and Kuiper belts**: tens of thousands of individual rocks advanced on the GPU, staying smooth.
- **Comets**: Halley, Hale-Bopp, 67P, NEOWISE, Swift-Tuttle (the Perseids' parent), Encke, Deep Impact's Tempel 1, Stardust's Wild 2 and 2024's Tsuchinshan-ATLAS; their dust and ion tails grow as they near the Sun. Watch a pass with one click.
- **Asteroids and distant bodies**: Vesta, Pallas, Psyche, Eros, Bennu, Ryugu, Arrokoth, Ida with its moon Dactyl, Lutetia, Mathilde; Earth's quasi-satellite Kamoʻoalewa, Cruithne and 2024 YR4; the dwarf planet candidates Sedna, Gonggong, Orcus and ringed Quaoar; beyond the Kuiper belt, the sednoid Leleākūhonua and FarFarOut, the most distant body ever observed.
- **Small moons**: Saturn's ring shepherds Pan, Daphnis, Prometheus and Pandora, and the orbit-swapping Janus–Epimetheus pair; Pluto's Styx, Nix, Kerberos and Hydra; Haumea's Hiʻiaka and Namaka, Eris's Dysnomia; Hyperion, Phoebe and Proteus.
- **Lagrange points**: Sun–Earth L1 (SOHO) and L2 (Webb), plus L3, L4 and L5, moving with Earth.
- **Interstellar visitors**: 'Oumuamua, 2I/Borisov and 3I/ATLAS on JPL's hyperbolic orbits.
- **Apophis 2029**: its pass 38,000 km from Earth on 13 April 2029, from JPL Horizons data, with the live Earth distance.
- **The heliosphere**: the termination shock and the heliopause, with the points where the Voyagers crossed them.
- **Galactic motion**: the Solar System moves through the Galaxy at about 248 km/s; the helical trails the planets draw with that motion are shown.
- **Habitable zones**: from the Kopparapu (2014) model, in the Solar System and around the star systems of the Galaxy.
- **Telescopes and probes**: Hubble, James Webb, Chandra, Spitzer, Kepler, TESS, Gaia, Euclid, the ISS, Voyager 1–2, Pioneer 10–11, New Horizons, Parker, Juno, Cassini, Europa Clipper, JUICE, MESSENGER, Galileo, Ulysses, Dawn (around Vesta and Ceres), OSIRIS-REx (Bennu), Rosetta (67P), BepiColombo in orbit around Mercury, Artemis I (Orion) returning from around the Moon, and the rovers Curiosity and Perseverance turning with Mars at their landing sites, all at their real positions from JPL Horizons. NASA 3D models, flight paths and the signal delay from Earth (U).
- **Live images**: the target Hubble and Webb are observing right now (Space Telescope Live), the real frames released in the last week and archive images of the target (MAST); the latest raw camera frames from Curiosity and Perseverance on Mars (NASA/JPL). Telescope data goes through the proxy of the `npm run dev` or `npm run preview` server.
- **Info cards**: for every body a comparison with Earth, its distance, the light travel time, its moons and "Did you know?" notes.

### The Milky Way
- **A 3D galaxy**: the bar, the bulge, a 16-layer disc and dust lanes; the disc's measured S-shaped warp. Labelled spiral arms, nearby stars, 150 globular clusters, the Magellanic Clouds and the Sagittarius Dwarf Galaxy.
- **The solar neighbourhood star by star** (`N`): Hipparcos and Gaia DR3 stars with measured distances around the Sun at their real 3D positions, with their real brightness and colours.
- **Measured spiral arms** (`L`): the arms' real positions from the maser parallaxes of Reid et al. (2019).
- **Seamless transition**: scroll out of the Solar System and the galaxy view opens; dive into the Sun to come back.
- **Explore menu** (`K`): about 60 destinations inside and beyond the Galaxy, each with a rich info card.
  - **Black holes**: Sgr A* with the S stars round it (real orbits; S2 from its spectroscopic solution, the others drawn up close with estimates from their brightness), Cygnus X-1, Gaia BH3.
  - **Nebulae**: the Crab, Orion, the Pillars of Creation, the Cosmic Cliffs, the Lagoon, the Trifid, the Horsehead, the Ring, the Cat's Eye, the Butterfly, Eta Carinae, Cassiopeia A, the Boomerang (the coldest place in the universe), the Red Rectangle, the Egg Nebula, SN 1987A and more. Volumetric models built from Hubble and Webb images with depth layers.
  - **Star systems**: Alpha Centauri, Proxima Centauri and its planets, Sirius, TRAPPIST-1's seven planets, Betelgeuse. Extreme worlds: the lava planet 55 Cancri e, the hottest planet KELT-9b, WASP-12b being swallowed by its star, Kepler-16b with two suns, Beta Pictoris and Tabby's star. Near neighbours: Kapteyn, Teegarden, Gliese 581; the directly imaged HR 8799, Kepler-90 with eight planets and J1407b with its giant rings. Stars are drawn with the same living surface shaders as the Sun.
  - **Pulsars**: Vela, the first pulsar discovered, the Double Pulsar, a magnetar and PSR B1257+12, where the first exoplanets were found, with their sweeping beams.
  - **Giant stars and clusters**: UY Scuti, VY Canis Majoris, Stephenson 2-18, the Pistol Star, P Cygni, Omega Centauri, the Pleiades, Westerlund 1 (Webb); the variable stars T Tauri and T Coronae Borealis, expected to erupt.
  - **Nearby suns and young discs**: Tau Ceti, Epsilon Eridani, Kepler-22, the blue hot Jupiter HD 189733b, Fomalhaut's dust belts (Webb), HL Tauri's planet-forming disc (ALMA), the dark clouds Barnard 68 and the Coalsack, the Tarantula Nebula.
  - **Large structures** (`V`): the Local Bubble round the Sun, the Radcliffe Wave, the Gould Belt, the Fermi bubbles, the Smith Cloud falling into the Galaxy, the Sagittarius and Magellanic streams, as clouds of glowing points at their real positions.

### Beyond the Milky Way
- **23 objects at their real distances**: Andromeda, Triangulum, the Whirlpool, the Pinwheel, the Sombrero, M87, Centaurus A, the Cigar, NGC 1300, the Antennae, Stephan's Quintet, the Cartwheel, Hoag's Object, the Tadpole, the Mice, Arp 220, the quasar 3C 273, Webb's First Deep Field and the gravitational lenses Pandora's Cluster, Abell 370 and the Cosmic Horseshoe. Added in 2026: the Sculptor Galaxy (NGC 253), the Black Eye (M64), DF2 with no dark matter and Dragonfly 44, nearly all dark matter, the giant IC 1101, Hanny's Voorwerp, Hercules A, Alcyoneus (the largest radio galaxy) and the Phoenix Cluster. December 2026: the lensed early galaxy MACS0647-JD.
- **Supermassive black holes**: M87*, M31*, Sombrero*, Centaurus A*, 3C 273, Holmberg 15A* and TON 618, 5.6 billion parsecs away.
- **Interstellar-style black holes**: gravitational lensing ray-traced through Schwarzschild geodesics, a thin accretion disc and the photon ring.
- **The universe map**: every point is a real galaxy. The nearby universe from 2MRS (44,000 galaxies, the whole sky), the distant web from SDSS (260,000 galaxies). The dark-matter density computed from the galaxies (`D`), the galaxy flow (`A`), the Laniakea basin (`L`), famous cosmic voids (`V`) and WMAP's microwave background map on the outer sphere. The Explore list on the left goes from near to far: Local Group galaxies, clusters and superclusters (Vela, Saraswati, the Ophiuchus outburst), walls and voids (Quipu, the Dipole Repeller, the Giant Arc, the Big Ring), the most distant light (Huge-LQG, the CMB Cold Spot).
- **The Local Group up close (3D)**: on the universe map, pick any of the Local Group's 25 photographed members from the left menu; the camera arrives face on, from the angle we see it from Earth. A galaxy that is a flat photo from afar turns, as you come closer, into the same 3D system as the nebulae and galaxies of the galaxy view: the whole photograph is draped over a relief shaped by the galaxy's structure (a tilted disc, an edge-on disc, a spheroidal dwarf, a deep cloud), soft particles carry the shape at grazing angles, and the picture sharpens from 1K to 4K to tiles. Each disc's orientation and tilt are measured from the light in its photograph; published inclinations are used for M31, M33, the LMC, NGC 300, NGC 3109 and WLM. DDO 125, DDO 190, NGC 4163, IC 4662 and IC 3104, which have no usable photograph on Wikimedia Commons, are cut from the DESI Legacy Surveys and DSS2. Behind them, the real galaxies of 2MRS and SDSS form a deep field.
- **Local Group evidence**: a scene entered from the universe map that measures dark matter from motions: the kinematics of dwarf galaxies, the Sagittarius stream, the Magellanic Stream, M31's orbit ensemble and the Milky Way–Andromeda merger from an N-body simulation (in about 9.4 billion years). Volumetric halos and an X-ray lens (`X`), exercises.
- **Dark matter film and 3D lab**: the "Film" button on the universe map tells the story of the Bullet Cluster collision cinematically. The gas collides and slows down, the dark matter passes through, and its position is found by gravitational lensing. The lab scene (`T`) simulates the same collision live in 3D.

### Physics playground (`P`)
Add new bodies to the Solar System and watch what happens with real physics.
- **Bodies you can add**: a black hole, a quasar, a pulsar, a magnetar, a white dwarf, a brown dwarf, a red dwarf, a Sun-like star, a blue giant, a Wolf-Rayet star, a Jupiter-like and an Earth-like planet, a rogue planet, the hypothetical Planet Nine, a Moon-sized body, an interstellar rock. The masses of Sgr A*, M87* and TON 618 are one click away.
- **Placement**: click in the scene and drag the velocity arrow, or enter the position, velocity and mass in a numeric form.
- **N-body simulation**: an adaptive-step leapfrog integrator in a Web Worker; a universal-variable Kepler solver for tight orbits.
- **Gravity at the speed of light**: a new body's pull and light reach each planet only after d/c. A body that vanishes keeps pulling until the news arrives.
- **Events**: collisions and mergers, break-up at the Roche limit, tidal stretching and spaghettification, ejection from the system, orbital capture. Time slows down automatically at a break-up.
- **Earth climate panel**: temperature, thermal inertia, X-ray dose, tidal force, atmospheric loss and impact energy, computed live.
- **Expected effect**: after each addition, when its gravity will arrive, which planets will be torn away and the closest approach are predicted.
- **14 ready-made scenarios**: a black hole grazing Earth, TON 618 four light years away, a pulsar in the Kuiper Belt, what if the Sun vanished, a Moon-sized impact on Earth, a binary black hole, Planet Nine, a nearby magnetar and more.
- **Time control**: speeds from 1 day/s to 100 years/s, jumps of +1, +5 and +100 years, "Back to today".

![Explore menu](docs/screenshots/kesfet-menusu.jpg)

### Camera and interface
- **Click and fly**: smooth zoom-and-pan along a van Wijk–Nuij path. On arrival the camera aligns with the target's celestial north.
- **Seamless scale**: zoom with the mouse wheel from kilometres to gigaparsecs.
- **Free camera** (`M`): orbit round the body under the cursor, look round in empty space, pan with the right button, with fling momentum.
- **Free flight**: fly through space with `W` `A` `S` `D`.
- **Cinematic and true scale**: switch between planet sizes and distances with one click.
- **Other**: search, layer toggles, adaptive graphics quality (Low, Medium, High, Ultra), touch support.

## Setup

Requires [Node.js](https://nodejs.org/) 20.19 or newer.

```bash
npm install
npm run dev
```

Then open `http://localhost:5173` in your browser. A Chromium-based browser with hardware acceleration enabled gives the best results.

### Other commands

| Command | Description |
|---|---|
| `npm run build` | Type check and production build (`dist/`) |
| `npm run preview` | Serves the built version locally |
| `npm run typecheck` | TypeScript check only |
| `npm run data` | Downloads the orbital and physical data again from JPL |
| `npm run textures` | Builds the 4K versions from the high-resolution source textures |
| `npm run hires` | Downloads the original images (up to 16K) of the nebulae and galaxies and cuts them into tiles (`public/tiles/`, ~170 MB, shipped in the repository; only needed to rebuild them) |
| `npm run spacecraft` | Downloads the telescope and probe trajectories again from JPL Horizons |
| `npm run spacecraft:models` | Simplifies NASA's 3D models into `public/models/spacecraft/` |
| `npm test` | Unit tests (`tests/`) |
| `npm run stars` | Builds the sky view's star catalogue (HYG, constellations) |
| `npm run milkyway` | Prepares the Milky Way panorama of the sky (ESO) |
| `npm run gaia` | Downloads faint stars from Gaia DR3 and splits them into layers (run `npm run stars` first) |
| `npm run conart` | Prepares Stellarium's constellation artwork |
| `npm run landscapes` | Builds sky-cut landscapes from Poly Haven panoramas |
| `npm run deepsky`, `npm run extragalactic` | Download the deep-sky and extragalactic object data |
| `npm run universe` | Builds the universe map's galaxy data (2MRS, SDSS) |
| `node scripts/build-localgroup.mjs` | Builds the Local Group pictures: flat photos for afar, 1K/4K full frames for the 3D versions, and each galaxy's measured shape |
| `npm run lg:data`, `npm run bake:lg` | Prepare the Local Group data and the M31 N-body simulation |
| `npm run bake:dm` | Precomputes the dark matter lab's simulation |

Raw source files (`assets-src/`) are not in the repository. Everything the app needs to run is under `public/`. Use the download scripts under `scripts/` to rebuild the sources.

## Language

The interface and all content are in Turkish and English. The language follows the browser (TR in a Turkish browser, EN elsewhere); switch it with the **TR · EN** toggle on the top bar, and the choice is remembered. It can also be forced with `?lang=en` or `?lang=tr`.

Texts are written in Turkish in the code and wrapped in `tx('…')`; their English is in the `src/i18n/en.json` dictionary. After adding new text: `npm run i18n:todo` dumps the untranslated texts under `scripts/i18n/out/work/`, translations go into `scripts/i18n/out/en/*.tsv`, then `npm run i18n:merge` and `npm run i18n:wrap`.

## Shortcuts

| Key | Action |
|---|---|
| `0`–`9` | The Sun and the planets |
| `←` `→` | Previous, next body |
| `/` or `Ctrl+K` | Search |
| `Space` | Pause, resume time |
| `W` `A` `S` `D`, `R` `F` | Free flight (`Shift` for fast) |
| `M` | Free camera |
| `H` | Overview |
| `Y` `E` `K` | Orbits, labels, belts |
| `G` | Galactic motion |
| `B` | Habitable zones |
| `P` | Physics playground |
| `K` (in the galaxy) | Explore menu |
| `L` (in the galaxy) | Measured spiral arms |
| `V` (in the galaxy) | Large structures |
| `T` `O` `D` (in the sky) | In the sky now, events, lessons |
| `L` (in the sky) | Settings panel |
| `D` `A` `L` `V` (in the universe) | Dark matter, flow, Laniakea, voids |
| `?` | Help |
| `Esc` | Back |

## Technology

- [Three.js](https://threejs.org/) (WebGL2) and more than 70 custom GLSL shaders
- [postprocessing](https://github.com/pmndrs/postprocessing): bloom, tone mapping, SMAA, the black hole lensing pass
- [GSAP](https://gsap.com/): interface animations
- [Vite](https://vitejs.dev/) and TypeScript
- A logarithmic depth buffer and a floating origin for precision at gigaparsec scales; layers in different units (parsecs and megaparsecs) drawn with matched cameras
- Web Workers for the physics simulation and for building the nebulae's depth models

## License

Copyright © 2026 Abrahamexe. All rights reserved.

The source code is available for reading only; this is not an open-source license. The code, the design and the other original work in this repository may not be copied, modified, used in other projects or distributed without written permission. See the [LICENSE](LICENSE) file for details.

## Sources and licenses

The sources of the textures, images and scientific data are listed in [docs/CREDITS.md](docs/CREDITS.md). Planet textures are from [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0); galaxy and deep-sky images are from NASA, ESA, CSA and ESO.
