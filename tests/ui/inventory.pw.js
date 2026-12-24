// UI inventory.
// Every control, panel and shortcut must be reachable in every view: the left menu's headings and
// lists, "Katmanlar", "Görünüm", the menu, the scale button and the tabs of the info card. Run through the Playwright MCP tool:
//   browser_run_code_unsafe { filename: "tests/ui/inventory.pw.js" }   (dev server on :5173)
// Set `page.__mobile = true` beforehand for the 390×844 pass.
async (page) => {
  const mobile = !!page.__mobile;
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1600, height: 900 });
  await page.goto('http://localhost:5173/?lang=tr&inventory=' + Date.now());
  await page.waitForFunction(() => window.__space && window.__space.views, null, { timeout: 60000 });
  // The interface comes in at the end of the opening flight; its panels cannot be opened before.
  await page.waitForSelector('.hud.is-ready', { timeout: 30000 });
  await page.waitForTimeout(3000);

  const missing = [];
  let checked = 0;
  const vis = async (sel) => {
    const loc = page.locator(sel);
    const n = await loc.count();
    for (let i = 0; i < n; i++) if (await loc.nth(i).isVisible()) return true;
    return false;
  };
  const has = async (view, name, any) => {
    checked++;
    for (const s of any) if (await vis(s)) return true;
    missing.push(`${view}: ${name}`);
    return false;
  };
  const attr = (sel, a) => page.evaluate(([s, a]) => document.querySelector(s)?.getAttribute(a) ?? null, [sel, a]);
  const key = async (view, name, k, sel, a) => {
    checked++;
    const before = await attr(sel, a);
    await page.keyboard.press(k);
    await page.waitForTimeout(250);
    const after = await attr(sel, a);
    if (before === after) missing.push(`${view}: kısayol ${k} (${name})`);
    await page.keyboard.press(k); // restore
    await page.waitForTimeout(250);
  };
  const click = async (any) => {
    for (const s of any) {
      const loc = page.locator(s);
      const n = await loc.count();
      for (let i = 0; i < n; i++) if (await loc.nth(i).isVisible()) return loc.nth(i).evaluate((el) => el.click());
    }
  };
  const open = async (sel) => (await click([sel]), page.waitForTimeout(350));
  const lists = async (view, scope, ids) => {
    for (const [id, row] of ids) {
      await open(`${scope} .dm-sec[data-sec="${id}"]`);
      await has(view, `liste ${id}`, [`${scope} .dm-row${row ? `[data-id="${row}"]` : ''}`, ...(row ? [] : [`${scope} .dm-empty`])]);
      await open(`${scope} .dm-back`);
    }
  };
  const layers = async (view, scope, attrs) => {
    await open(`${scope} .pb-btn`);
    for (const a of attrs) await has(view, `katman ${a}`, [`${scope} [${a}]`]);
    await esc();
  };
  const esc = () => page.keyboard.press('Escape').then(() => page.waitForTimeout(300));

  // ---- Every view ---------------------------------------------------------------------------
  const common = async (view) => {
    await has(view, 'ara', ['.search-trigger']);
    await has(view, 'menü', ['.main-menu .pb-btn']);
    await has(view, 'görünüm', ['.view-pop .pb-btn']);
    await has(view, 'ölçek düğmesi', ['.sp [aria-current="location"]']);
    await open('.main-menu .pb-btn');
    for (const [n, s] of [['dil', '.lang button'], ['kalite', '.segmented button'], ['otomatik', '.pb-check input'], ['yardım', '.pb-keys summary']]) await has(view, `menü: ${n}`, [`.main-menu ${s}`]);
    await esc();
    await page.keyboard.press('/');
    await page.waitForTimeout(300);
    await has(view, 'arama kutusu', ['.search-dialog input']);
    await has(view, 'arama sonuçları', ['.search-option']);
    await esc();
    const cur = await page.evaluate(() => [...document.querySelectorAll('.sp')].find((e) => e.checkVisibility({ visibilityProperty: true }))?.querySelectorAll('[data-level]').length);
    checked++;
    if (cur !== 7) missing.push(`${view}: yedi ölçek (${cur})`);
  };

  // ---- Solar system -------------------------------------------------------------------------
  const S = 'solar';
  if (!mobile) for (const [n, s] of [['marka', '.brand'], ['canlı okuma', '.readout'], ['geliştirici', '.dev-toggle'], ['hız', '.time-rate']]) await has(S, n, [s]);
  await common(S);
  await layers(S, '.lay-solar', ['orbits', 'labels', 'belts', 'habitable', 'galaxy'].map((n) => `data-layer="${n}"`));
  await lists(S, '.hud-left', [['planet', 'pluto'], ['moon', 'europa'], ['dwarf', 'ceres'], ['asteroid', ''], ['comet', ''], ['region', ''], ['craft', 'hubble']]);
  await has(S, 'oyun alanı', ['.hud-left [data-sec="playground"]']);
  for (const a of ['slower', 'play', 'faster', 'now']) await has(S, `zaman ${a}`, [`.time [data-act="${a}"]`]);
  await has(S, 'tarih', ['.time-date']);
  await has(S, 'genel görünüm', ['.tools > .btn-icon']);
  await open('.tools .pb-btn');
  await has(S, 'Sinematik/Gerçek', ['.tools .segmented >> nth=0']);
  await has(S, 'Yörünge/Serbest', ['.tools .segmented >> nth=1']);
  await esc();
  for (const [n, k] of [['orbits', 'y'], ['labels', 'e'], ['belts', 'k'], ['habitable', 'b'], ['galaxy', 'g']]) await key(S, n, k, `.lay-solar [data-layer="${n}"]`, 'aria-pressed');
  {
    checked++;
    const paused = () => page.evaluate(() => window.__space.engine.time.paused);
    const before = await paused();
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Space');
    await page.waitForTimeout(250);
    if ((await paused()) === before) missing.push(`${S}: kısayol Space (zaman)`);
    await page.keyboard.press('Space');
  }

  {
    // The spacecraft list is a mode: true scale while it is open, the scale from before once it is left.
    checked++;
    const state = () => page.evaluate(() => `${window.__space.nav.scaleMode()} ${!!document.querySelector('.hud-left .dm-row[data-id="hubble"]')}`);
    const before = await state();
    await page.keyboard.press('u');
    await page.waitForTimeout(4000);
    const during = await state();
    await page.keyboard.press('u');
    await page.waitForTimeout(4000);
    if (during !== 'real true' || (await state()) !== before) missing.push(`${S}: uzay araçları modu (U)`);
  }

  // Info panel (Mars).
  await open('.hud-left [data-sec="planet"]');
  await click(['.dm-row[data-id="mars"]']);
  await page.waitForTimeout(4500);
  const P = 'bilgi paneli';
  for (const [n, s] of [['kapat', '.panel-close'], ['başlık', '.panel-title'], ['tür', '.panel-type'], ['tek cümle', '.panel .ct-lead'], ['yaklaş', '.panel-actions [data-fly]'], ['dört sayı', '.panel .ct-main'], ['Güneşe uzaklık', '.panel-live [data-live="d"]'], ['bilgi', '.panel .fact'], ['kaynak', '.panel .panel-src']]) await has(P, n, [s]);
  for (const [id, s] of [['numbers', '.stats'], ['moons', '.ct-list [data-fly]'], ['compare', '.compare'], ['story', '.prose']]) {
    await open(`.panel [data-ct="${id}"]`);
    await has(P, `sekme ${id}`, [`.panel .ct-pane ${s}`]);
  }
  await open('.panel [data-ct="summary"]');
  await click(['.panel-close']);
  await page.waitForTimeout(500);

  // ---- Galaxy ------------------------------------------------------------------------------------
  await page.evaluate(() => window.__space.views.goToGalaxy());
  await page.waitForFunction(() => window.__space.views.galaxy.active, null, { timeout: 40000 });
  await page.waitForTimeout(8000);
  const G = 'galaksi';
  await common(G);
  const gx = '.gx-left';
  await lists(G, gx, [['nebulae', 'orion'], ['stars', ''], ['clusters', ''], ['systems', ''], ['holes', 'sgr-a'], ['structures', '']]);
  // The full catalogues: behind the last row of each sub-heading.
  for (const [id, pages] of [['nebulae', ['hii', 'remnants', 'planetaries']], ['stars', ['st-near', 'st-bright', 'st-super', 'st-giant', 'st-main', 'st-red']], ['clusters', ['globulars', 'open']], ['systems', ['systems']], ['holes', ['holes', 'pulsars']]]) {
    await open(`${gx} .dm-sec[data-sec="${id}"]`);
    for (const p of pages) {
      await page.waitForSelector(`${gx} [data-page="${p}"]`, { timeout: 15000 }).catch(() => 0);
      await open(`${gx} [data-page="${p}"]`);
      await page.waitForSelector(`${gx} .dm-row:not(.dm-all)`, { timeout: 8000 }).catch(() => 0);
      await has(G, `katalog ${p}`, [`${gx} .dm-row:not(.dm-all)`]);
      await has(G, `katalog kaynağı ${p}`, [`${gx} .dm-source`]);
      await open(`${gx} .dm-back`);
    }
    await open(`${gx} .dm-back`);
  }
  await layers(G, '.lay-galaxy', ['data-labels', 'data-orbits', 'data-near', 'data-structs', 'data-catalog', 'data-arms', 'data-hz', 'data-sunpath']);
  for (const s of ['data-pause', 'data-speed', 'data-overview']) await has(G, s, [`.galaxy-hud:not(.universe-hud) [${s}]`]);
  if (!mobile) for (const s of ['.galaxy-readout', '.galaxy-credit']) await has(G, s, [`.galaxy-hud:not(.universe-hud) ${s}`]);
  for (const [a, k] of [['data-labels', 'e'], ['data-orbits', 'y'], ['data-structs', 'v'], ['data-arms', 'l'], ['data-hz', 'b']]) await key(G, a, k, `.lay-galaxy [${a}]`, 'aria-pressed');
  await page.keyboard.press('k');
  await page.waitForTimeout(400);
  await has(G, 'K ile arama', ['.search-dialog input']);
  await esc();
  await open(`${gx} [data-sec="about"]`);
  await has(G, 'Samanyolu kartı', ['.galaxy-hud:not(.universe-hud) .galaxy-card']);

  // ---- Universe ----------------------------------------------------------------------------------
  await page.evaluate(() => window.__space.views.goToUniverse());
  await page.waitForFunction(() => window.__space.views.inUniverse, null, { timeout: 40000 });
  await page.waitForTimeout(5000);
  const U = 'evren';
  await common(U);
  const un = '.universe-hud .dm:not([hidden])';
  // The lessons are out until they are made anew (src/config/lessons.ts).
  checked++;
  if (await page.locator('.universe-hud :is([data-sec="watch"], [data-sec="evidence-list"], [data-sec="lab"]), .lab').count()) missing.push(`${U}: dersler gizli olmalı`);
  await layers(U, '.lay-universe', ['galaxies', 'darkMatter', 'gas', 'flow', 'basin'].map((l) => `data-layer="${l}"`).concat('data-labels'));
  await open('.universe-bar .pb-btn');
  await has(U, 'sinematik/bilimsel', ['.universe-bar .segmented >> nth=0']);
  await has(U, 'kamera', ['.universe-bar .segmented >> nth=1']);
  await esc();
  if (!mobile) for (const s of ['.galaxy-readout', '.galaxy-credit']) await has(U, s, [`.universe-hud ${s}`]);
  await open(`${un} [data-sec="about"]`);
  await has(U, 'bu harita nedir', ['.universe-hud .galaxy-card']);

  // ---- Sky -----------------------------------------------------------------------------------------
  await page.evaluate(() => window.__space.views.navigateTo('surface'));
  await page.waitForFunction(() => window.__space.views.level === 'surface', null, { timeout: 60000 });
  await page.waitForTimeout(5000);
  const K = 'gökyüzü';
  await common(K);
  await lists(K, '.sf-left', [['bodies', 'Moon'], ['constellations', ''], ['stars', ''], ['deepsky', ''], ['showers', ''], ['satellites', '']]);
  await layers(K, '.lay-surface', ['lines', 'names', 'art', 'bounds', 'labels', 'deepsky', 'satellites', 'meteors', 'atmosphere', 'ground', 'altaz', 'equatorial', 'ecliptic', 'meridian', 'galactic'].map((l) => `data-layer="${l}"`));
  for (const s of ['data-pause', 'data-rate', 'data-now', 'data-date', 'data-dir']) await has(K, s, [`.surface-bar [${s}]`]);
  await open('.surface-bar .pb-btn');
  for (const s of ['data-proj', 'data-landscape']) await has(K, s, [`.surface-bar [${s}]`]);
  await esc();
  await open('.sf-left [data-sec="settings"]');
  await has(K, 'konum paneli', ['.sf-panel [data-city]']);

  return { ok: missing.length === 0, missing, checked, mobile };
}
