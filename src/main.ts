import { PhotoVolume } from './galaxy/objects/PhotoVolume';
import './ui/styles/base.css';
import './ui/styles/hud.css';
import './ui/styles/mission.css';
import './ui/styles/surface.css';
import './ui/styles/menu.css';
import { LinearMipmapLinearFilter, MathUtils } from 'three';
import WebGL from 'three/addons/capabilities/WebGL.js';
import { registerShaderChunks } from './shaders/chunks';
import { Engine } from './core/Engine';
import { LowRes } from './core/LowRes';
import { setWarmer } from './core/warm';
import { calm, setMotion } from './core/calm';
import { Loader } from './core/Loader';
import { directionToPose, type OrbitPose } from './core/CameraRig';
import { Sun } from './bodies/Sun';
import { Starfield } from './bodies/Starfield';
import { SolarSystem } from './bodies/SolarSystem';
import { GalacticMotion } from './bodies/GalacticMotion';
import { HabitableZoneRing } from './bodies/HabitableZoneRing';
import { habitableZone } from './physics/habitable';
import { science } from './core/Science';
import { scale } from './core/scale';
import { KM_PER_AU } from './config/astro';
import { GalaxyView } from './galaxy/GalaxyView';
import { ViewSwitch } from './core/ViewSwitch';
import { GalaxyHud } from './ui/GalaxyHud';
import { UniverseHud } from './ui/UniverseHud';
import { setLessonApp } from './ui/lessons/lessons';
import { UniverseView } from './universe/UniverseView';
import { SurfaceView } from './surface/SurfaceView';
import { SurfaceHud } from './ui/SurfaceHud';
import { Selection } from './core/Selection';
import { Picker } from './core/Picker';
import { Navigator } from './core/Navigator';
import { Input } from './core/Input';
import { ScaleTransition } from './core/ScaleTransition';
import { QualityManager } from './core/QualityManager';
import { bindMainRender, yieldMainRender } from './ui/darkmatter/gate';
import { Hud } from './ui/Hud';
import { Share } from './ui/Share';
import { Tour } from './ui/Tour';
import { LoadingScreen } from './ui/LoadingScreen';
import { strings } from './i18n';
import { CAMERA, STARFIELD } from './config/visual';
import { QUALITY_PRESETS } from './config/quality';
import { galacticToScene } from './physics/frames';
import { Playground } from './playground/Playground';
import { PlaygroundPanel } from './ui/PlaygroundPanel';
import { SpacecraftLayer } from './spacecraft/SpacecraftLayer';
import { SkyGrids } from './bodies/SkyGrids';
import { loadBelts } from './bodies/beltData';

/**
 * Opening shot: the camera looks at the Sun with the galactic core a little
 * to one side, then drifts in on a shallow arc.
 */
function introPoses(sunRadius: number): { from: OrbitPose; to: OrbitPose } {
  const c = CAMERA.intro;
  const towardsCore = galacticToScene(0, 0);
  // Camera sits opposite the core, so looking at the Sun means looking at the core.
  const base = directionToPose(towardsCore.negate(), 1);
  const azimuth = base.azimuth + MathUtils.degToRad(c.azimuthOffsetDeg);
  const elevation = MathUtils.degToRad(c.elevationDeg);
  return {
    from: {
      distance: sunRadius * c.fromRadii,
      azimuth: azimuth - MathUtils.degToRad(c.sweepDeg),
      elevation: elevation * 2.2,
    },
    to: { distance: sunRadius * c.toRadii, azimuth, elevation },
  };
}

async function boot(): Promise<void> {
  registerShaderChunks();

  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const loading = new LoadingScreen(document.body);

  if (!WebGL.isWebGL2Available()) {
    loading.showError(strings().errors.webgl);
    return;
  }

  const engine = new Engine(canvas);
  const loader = new Loader(engine.renderer);
  loader.onProgress((r) => loading.setProgress(r));
  // The belts' catalogue (an empty belt rather than no app, should it not arrive).
  const beltBodies = loadBelts(`${import.meta.env.BASE_URL}data/belts.bin`).catch(() => ({ main: [], kuiper: [] }));

  // ---- Scene ----------------------------------------------------------------
  const starfield = new Starfield(engine.sky, engine.world);
  starfield.bakeNebula(engine.renderer);
  engine.add(starfield);

  const grids = new SkyGrids(engine.sky);
  const sun = new Sun(engine.world, engine.origin);
  engine.add(sun, 0, true);
  engine.addLate(sun.viewUpdater, 0, true);
  engine.postfx.setFlareSource(sun);

  const belts = await beltBodies;
  const system = new SolarSystem(engine, loader, sun, belts);
  engine.rig.setSurfaceQuery((p) => system.surfaceDistance(p));
  // Habitable zone round the Sun (Kopparapu et al. 2014), in the ecliptic,
  // drawn through the same distance mapping as the orbits.
  const sunHz = new HabitableZoneRing(habitableZone(5772, 1), (au) => scale.distance(au * KM_PER_AU));
  sunHz.mesh.rotation.x = -Math.PI / 2;
  engine.world.add(sunHz.mesh);
  scale.onChange(() => sunHz.rebuild());
  const syncHz = () => (sunHz.mesh.visible = science.habitableZones);
  science.onChange(syncHz);
  syncHz();

  // Telescopes and probes: registered before the labels and search are built.
  const spacecraft = new SpacecraftLayer(engine, system);

  const galactic = new GalacticMotion(engine, sun, system.planets);
  galactic.onChange((on) => system.setGalacticFrame(on));
  galactic.enabled = true;
  // After the system's view update (focus uniforms are set there).
  engine.addLate(galactic, 0, true);

  // ---- Interaction --------------------------------------------------------------
  const selection = new Selection();
  const nav = new Navigator(engine, system, selection);
  const picker = new Picker(engine.camera, canvas, system, engine.origin);
  new Input(engine, canvas, picker, selection, nav);
  engine.rig.setPickQuery((x, y) => picker.pick(x, y)?.body ?? null);
  const syncCraftHighlight = () => spacecraft.highlight(selection.selected?.id ?? null, selection.hovered?.id ?? null);
  selection.onSelect(syncCraftHighlight);
  selection.onHover(syncCraftHighlight);

  const galaxy = new GalaxyView(engine, starfield, loader);
  const views = new ViewSwitch(engine, galaxy, sun, nav, selection);
  const universe = new UniverseView(engine, loader);
  views.attachUniverse(universe);
  setWarmer(async (o) => {
    await calm(() => galaxy.wanted);
    await engine.postfx.precompileObject(o, galaxy.camera, galaxy.scene);
    await engine.postfx.uploadTextures(o);
    await engine.postfx.rehearse(o, galaxy.camera);
  });
  setMotion(() => engine.rig.isFlying || views.moving || galaxy.moving || universe.moving);
  const galaxyHud = new GalaxyHud(engine, galaxy, (level) => views.navigateTo(level));
  const universeHud = new UniverseHud(engine, universe, (level) => views.navigateTo(level));
  setLessonApp({ engine, views, nav, galaxy, universe });
  views.scaleHandler = (id) => universeHud.selectScale(id);
  views.placeHandler = (id) => universeHud.goPlace(id);
  galaxyHud.showOnMap = (id) => views.showOnMap(id);
  const surface = new SurfaceView(engine, loader);
  views.attachSurface(surface);
  const surfaceHud = new SurfaceHud(engine, surface, (level) => views.navigateTo(level), (id) => views.leaveSurfaceTo(id), (id) => views.showInGalaxy(id));

  const quality = new QualityManager(engine, system, starfield);
  const syncGalaxyQuality = () => {
    galaxy.model.volume.quality = QUALITY_PRESETS[quality.level].volume;
    galaxy.model.sky.quality = QUALITY_PRESETS[quality.level].sky;
    LowRes.scale = QUALITY_PRESETS[quality.level].gas;
    PhotoVolume.steps = QUALITY_PRESETS[quality.level].bodySteps;
    surface.landscape.sharp = quality.level !== 'low';
    universe.simDetail = QUALITY_PRESETS[quality.level].simPoints;
  };
  quality.onChange(syncGalaxyQuality);
  syncGalaxyQuality();
  bindMainRender({ start: () => engine.start(), stop: () => engine.stop(), isRunning: () => engine.isRunning(), level: () => quality.level });
  // The colliding galaxies may hold the engine stopped; any input wakes it.
  for (const type of ['pointerdown', 'wheel', 'keydown']) document.addEventListener(type, yieldMainRender, { capture: true, passive: true });
  const scaleTransition = new ScaleTransition();
  // Before bodies move this frame, so positions use the new blend.
  engine.add(scaleTransition, -10);
  const playground = new Playground(engine, system, sun, galactic, starfield, loader);
  views.onChange((on) => on && playground.exit());
  // The playground is its own world: zooming out to light-years stays here.
  playground.onChange(() => spacecraft.setPlayground(playground.active));
  const hud = new Hud({ engine, loader, system, galactic, views, selection, nav, scaleTransition, quality, playground, spacecraft, place: () => ({ site: surface.site, name: surface.siteName, offsetMin: (d) => surfaceHud.offsetMin(d) }), viewLayers: [galaxyHud.layers.el, universeHud.layers.el, surfaceHud.layers.el] });
  hud.search.add({ on: () => universe.active, items: () => universeHud.searchItems(), more: () => universeHud.searchMore() });
  hud.search.add({ on: () => galaxy.active, items: () => galaxyHud.searchItems(), more: () => galaxyHud.searchMore() });
  hud.search.add({ on: () => surface.active, items: () => surfaceHud.searchItems() });
  galaxyHud.openSearch = () => hud.search.open();
  new PlaygroundPanel(engine, playground);
  const share = new Share({ ctx: hud.ctx, galaxy, galaxyHud, universe, universeHud, surface });
  const shared = share.read();
  const tour = new Tour(hud.ctx);
  hud.ctx.tour = () => {
    hud.beforeTour();
    void tour.run();
  };
  const firstVisit = !shared && Tour.wanted();
  views.onChange((on) => on && hud.showNotice(strings().galaxy.enterNotice));
  engine.rig.onMapModeChange((on) => on && hud.showNotice(strings().tools.cameraFreeNotice));
  engine.onContextLost(() => hud.showNotice(strings().errors.contextLost));

  engine.rig.setFocus(sun);
  const intro = introPoses(sun.getRadius());
  engine.rig.setPose(intro.from);

  // ---- Textures: low-res first (blocking), high-res swapped in later --------
  const mw = STARFIELD.milkyWay;
  const skyOpts = { mipmaps: false, wrapRepeatS: true } as const;
  loader
    .load(mw.textureLow, skyOpts)
    .then((t) => {
      starfield.setMilkyWayTexture(t);
      // Same image, separate GPU texture with mipmaps for the diffuse glow.
      const glow = t.clone();
      glow.generateMipmaps = true;
      glow.minFilter = LinearMipmapLinearFilter;
      glow.needsUpdate = true;
      starfield.setMilkyWayGlowTexture(glow);
    })
    .catch(() => loading.showError(strings().errors.load));

  await loader.whenIdle();

  // Compile every program and draw one frame while the overlay still hides it.
  await engine.postfx.precompile(engine.scene, engine.camera);
  engine.renderOnce();
  engine.start();

  void loading.finish();
  // Opening shot: approach the Sun, hold a beat, then settle
  // into the system overview, unless the user has already taken control.
  let userTookOver = false;
  // A shared link goes straight to its view.
  if (shared) userTookOver = true;
  let introOver = () => {};
  // Nothing loads or compiles behind it: that is what made it stutter.
  loader.quiet = new Promise((r) => (introOver = r));
  const takeOver = () => {
    userTookOver = true;
    introOver();
  };
  const offInterrupt = engine.rig.onInterrupt(takeOver);
  for (const ev of ['pointerdown', 'wheel', 'keydown'] as const) window.addEventListener(ev, takeOver, { once: true });
  if (shared) {
    introOver();
    void share.open(shared);
  } else if (firstVisit) {
    // The first time, the approach is the tour's first stop; the interface waits for its end.
    void tour.run(() => engine.rig.flyPose(intro.from, intro.to, CAMERA.intro.durationS)).then(() => {
      offInterrupt();
      hud.reveal();
    });
  } else void engine.rig.flyPose(intro.from, intro.to, CAMERA.intro.durationS).then(() => {
    window.setTimeout(() => {
      offInterrupt();
      // Not over a flight the user started meanwhile (e.g. "Samanyolu" from the scale path).
      if (!userTookOver && !selection.selected && !engine.rig.isFlying && !views.inGalaxy && !views.inUniverse) void nav.home();
    }, CAMERA.intro.holdS * 1000);
  });
  /** What the other views need, one thing after the other, while the camera rests. */
  const prepareViews = async () => {
    await new Promise((r) => window.setTimeout(r, 400));
    // Before any waiting: a flight already on its way may itself be waiting for what loads now.
    introOver();
    await calm();
    await galaxy.warmUp();
    await calm();
    // The sky view's stars and shaders, so going there never waits.
    await surface.prepare().catch(() => undefined);
    await calm();
    // ~25 MB of catalogues: fetched ahead only where data is not counted.
    if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) await universe.warmUp().catch(() => undefined);
  };
  window.setTimeout(() => void prepareViews(), (CAMERA.intro.durationS + CAMERA.intro.holdS) * 1000 + 200);
  // HUD arrives while the camera settles.
  if (!firstVisit) window.setTimeout(() => hud.reveal(), CAMERA.intro.durationS * 1000 * CAMERA.intro.hudRevealAt);

  loader
    .loadDeferred(mw.textureHigh, skyOpts)
    .then((t) => starfield.setMilkyWayTexture(t))
    .catch(() => {
      /* keep the low-res sky */
    });

  // Developer panel (F2): also for curious users, loaded as its own chunk.
  const { setupDevTools } = await import('./utils/DevTools');
  setupDevTools(engine, { sun, starfield, system, nav, galactic, views, selection, spacecraft, grids, quality });
  if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __pg: playground, __surface: surface, __views: views });
  if (import.meta.env.DEV) {
    // Test hook: open the sky at an instant (ISO, UTC), looking at an azimuth or a body.
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (window as unknown as Record<string, unknown>).__go = async (iso: string, az: number | string, alt: number, fov: number) => {
      if (!surface.active) {
        views.goToSurface();
        for (let i = 0; i < 60 && !surface.active; i++) await wait(250);
        await wait(1500);
      }
      engine.time.paused = true;
      engine.time.setJd(Date.parse(iso) / 86400000 + 2440587.5);
      await wait(300);
      const sky = surface.sky!;
      surface.look.az = typeof az === 'string' ? sky.bodies[az as 'Sun'].az : az;
      surface.look.alt = alt;
      surface.look.fov = fov;
      await wait(600);
      return { sun: sky.bodies.Sun.alt, moon: [sky.bodies.Moon.alt, sky.bodies.Moon.az], limit: surface.limit };
    };
  }
}

void boot();
