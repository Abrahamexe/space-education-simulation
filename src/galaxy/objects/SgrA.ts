import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineLoop, Matrix3, Matrix4, Vector3, type ShaderMaterial } from 'three';
import { KM_PER_AU } from '../../config/astro';
import { AU_PER_PC, DEEP_DAYS_PER_SECOND, RS_KM_PER_SUN, S_STARS, SGR_A_FACTS, SGR_A_MASS_SUN, SUN_RADIUS_AU, type SStar } from '../../config/deepsky';
import { discLook } from './discLooks';
import { AnimatedStar, starKind } from './AnimatedStar';
import { locale } from '../../i18n/core.ts';
import { R0_PC } from '../../config/galaxy';
import { solveKepler } from '../../physics/orbits';
import { makePoints } from '../GalaxyModel';
import { makeGlow } from './StarGlow';
import { GAL } from '../GalaxyModel';
import { DEG, rotationOf, skyFrame, temperatureColor, yearNow, type BlackHoleInfo, type DeepContext, type DeepObject, type DeepTarget, type StarPoints } from './common';
import { tx } from '../../i18n/core.ts';

/** A lesson sets the date of the stars round the hole itself (decimal year). */
export const S_YEAR: { now: number | null } = { now: null };

/**
 * Sgr A*, the black hole at the centre of the Milky Way: ray-traced with an
 * accretion disc seen nearly edge-on (the "Interstellar" view), and the
 * S-stars on their measured orbits around it, in AU (the group maps AU to
 * pc so these tiny sizes stay well-conditioned).
 */
export class SgrA implements DeepObject {
  readonly group = new Group();
  readonly targets: DeepTarget[] = [];
  readonly blackHoles: BlackHoleInfo[] = [];
  readonly position = GAL.centre.clone();
  private readonly frame: Matrix4;
  private readonly sStars: StarPoints;
  private readonly sTargets: DeepTarget[] = [];
  private readonly orbitLines: LineLoop<BufferGeometry, LineBasicMaterial>[] = [];
  private year = yearNow();
  private readonly tmp = new Vector3();
  private readonly tmpInv = new Matrix4();
  private readonly marker: ReturnType<typeof makeGlow>;
  /** Each S-star up close: an animated hot star at its estimated size and temperature, and its glow. */
  private readonly bodies: { star: AnimatedStar; group: Group; glow: ReturnType<typeof makeGlow>; radiusAu: number }[] = [];
  private readonly camLocal = new Vector3();

  constructor() {
    const dirFromSun = this.position.clone().normalize();
    const sky = skyFrame(dirFromSun, this.position);
    this.frame = sky.clone().multiply(new Matrix4().makeScale(1 / AU_PER_PC, 1 / AU_PER_PC, 1 / AU_PER_PC));
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(this.frame);
    this.group.name = 'sgr-a';

    // Hole frame: disc normal tilted 10° from celestial north towards us,
    // so from Earth's side the disc is seen almost edge-on (inclination 80°).
    const tilt = 10 * DEG;
    const y = new Vector3(0, Math.cos(tilt), Math.sin(tilt));
    const x = new Vector3(1, 0, 0);
    const z = new Vector3().crossVectors(x, y);
    const local = new Matrix3().set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
    const rot = rotationOf(sky).multiply(local);
    const rsPc = (SGR_A_MASS_SUN * RS_KM_PER_SUN) / KM_PER_AU / AU_PER_PC;
    this.blackHoles.push({
      id: 'sgr-a',
      position: this.position.clone(),
      rsPc,
      rot,
      disc: discLook('sgr-a'),
    });

    // S-stars and their orbits.
    const pos = new Float32Array(S_STARS.length * 3);
    const col = new Float32Array(S_STARS.length * 3);
    for (let i = 0; i < S_STARS.length; i++) col.set([0.75, 0.85, 1.0], i * 3);
    this.sStars = makePoints(pos, col, new Float32Array(S_STARS.length).fill(3), { brightness: 1.8, nearFade: 0, minPx: 3, maxPx: 8 });
    this.sStars.name = 's-stars';
    this.group.add(this.sStars);
    for (const [index, s] of S_STARS.entries()) {
      // The star itself, drawn when the camera is near it (a few thousand of its radii).
      const radiusAu = s.radiusSun * SUN_RADIUS_AU;
      const body = new Group();
      body.name = `sstar-${s.id}`;
      const star = new AnimatedStar(radiusAu, 1 / AU_PER_PC, s.tempK, starKind(s.tempK, s.radiusSun, false), 7001 + index * 13);
      body.add(star.group);
      const glow = makeGlow(temperatureColor(s.tempK), radiusAu * 2.6, 2.2, 16, 0.12);
      body.add(glow);
      body.visible = false;
      this.group.add(body);
      this.bodies.push({ star, group: body, glow, radiusAu });
      const g = new BufferGeometry();
      const seg = 720;
      const arr = new Float32Array(seg * 3);
      for (let k = 0; k < seg; k++) {
        this.orbitPoint(s, s.tP + (k / seg) * s.P, this.tmp);
        arr.set([this.tmp.x, this.tmp.y, this.tmp.z], k * 3);
      }
      g.setAttribute('position', new BufferAttribute(arr, 3));
      const line = new LineLoop(
        g,
        new LineBasicMaterial({
          color: s.id === 'S2' ? 0xf2b35e : 0x6f86b8,
          transparent: true,
          opacity: s.id === 'S2' ? 0.55 : 0.3,
          depthWrite: false,
          blending: AdditiveBlending,
        }),
      );
      line.frustumCulled = false;
      line.userData.opacity = line.material.opacity;
      this.orbitLines.push(line);
      this.group.add(line);
      const t: DeepTarget = {
        id: `sstar-${s.id}`,
        name: s.id,
        fact: sStarFact(s),
        kind: 'star',
        position: new Vector3(),
        range: [0, 0.12],
        // Fly in close enough to see the star as a disc, with the black hole's direction behind.
        framePc: (radiusAu * 9) / AU_PER_PC,
        minPc: (radiusAu * 1.6) / AU_PER_PC,
        // Kept pointing from the hole through the star (update): arriving, the hole is behind it.
        viewDir: new Vector3(0, 0, 1),
        priority: s.id === 'S2' ? 6 : 2,
        maxDistPc: 0.5,
      };
      this.sTargets.push(t);
    }

    const toSun = dirFromSun.clone().negate();
    // Arrive along the disc plane, 8° above it, from Earth's side.
    const view = new Vector3(0, 0, 1).applyMatrix3(rotationOf(sky));
    const normalW = y.clone().applyMatrix3(rotationOf(sky));
    view.addScaledVector(normalW, -view.dot(normalW)).normalize().addScaledVector(normalW, Math.tan(8 * DEG)).normalize();
    // "Sgr A*" goes straight to the film view: along the disc, 8° above it,
    // disc level on screen. The S-star orbits are a separate stop.
    this.targets.push(
      {
        id: 'sgr-a',
        name: tx('Sgr A* kara deliği'),
        fact: SGR_A_FACTS.text,
        facts: SGR_A_FACTS,
        kind: 'blackhole',
        category: 'blackhole',
        position: this.position,
        range: [rsPc * 400, 1500],
        framePc: rsPc * 38,
        priority: 9,
        viewDir: view,
        up: normalW.clone(),
        minPc: rsPc * 2.4,
        maxDistPc: 2500,
        distPc: R0_PC,
      },
      {
        id: 'sstars',
        name: tx('S yıldızları'),
        fact: tx("Sgr A*'nın çevresinde birkaç on yılda bir dolanan yıldızlar. Yörüngeleri kara deliğin kütlesini ölçtü ve genel göreliliği doğruladı (Nobel 2020). Kara delik bu ölçekte bir nokta kadar küçük."),
        kind: 'blackhole',
        position: this.position,
        range: [0.004, 0.2],
        framePc: 0.03,
        priority: 7,
        viewDir: toSun,
        maxDistPc: 0.5,
      },
      ...this.sTargets,
    );
    // From afar the hole is far too small to see: a warm glow marks it.
    this.marker = makeGlow([1.0, 0.62, 0.3], 30, 1.8, 7, 0.15);
    this.group.add(this.marker);
  }

  /** S-star position (AU, sky frame: x west, y north, z towards us) at a decimal year. */
  private orbitPoint(s: SStar, year: number, out: Vector3): Vector3 {
    const aAu = s.a * R0_PC;
    const M = (2 * Math.PI * (year - s.tP)) / s.P;
    const E = solveKepler(M, s.e);
    const nu = 2 * Math.atan2(Math.sqrt(1 + s.e) * Math.sin(E / 2), Math.sqrt(1 - s.e) * Math.cos(E / 2));
    const r = aAu * (1 - s.e * Math.cos(E));
    const u = s.omega * DEG + nu;
    const O = s.Omega * DEG;
    const inc = s.i * DEG;
    const north = r * (Math.cos(u) * Math.cos(O) - Math.sin(u) * Math.sin(O) * Math.cos(inc));
    const east = r * (Math.cos(u) * Math.sin(O) + Math.sin(u) * Math.cos(O) * Math.cos(inc));
    const away = r * Math.sin(u) * Math.sin(inc);
    return out.set(-east, north, -away);
  }

  scaled(): ShaderMaterial[] {
    return [this.sStars.material, this.marker.material, ...this.bodies.map((b) => b.glow.material)];
  }

  update(ctx: DeepContext): void {
    // S-star positions always (labels and flights need them).
    this.year = S_YEAR.now ?? (ctx.live ? yearNow() : this.year + (ctx.dt * DEEP_DAYS_PER_SECOND) / 365.25);
    const pos = this.sStars.geometry.getAttribute('position') as BufferAttribute;
    S_STARS.forEach((s, i) => {
      this.orbitPoint(s, this.year, this.tmp);
      pos.setXYZ(i, this.tmp.x, this.tmp.y, this.tmp.z);
      this.sTargets[i].position.copy(this.tmp).applyMatrix4(this.frame);
      this.sTargets[i].viewDir!.copy(this.sTargets[i].position).sub(this.position).normalize();
    });
    pos.needsUpdate = true;

    const dist = ctx.camera.position.distanceTo(this.position);
    const near = dist < 50;
    this.group.visible = near;
    if (!near) return;
    // Stars up close: only the ones the camera is near (each is a full animated photosphere).
    this.group.updateMatrixWorld(true);
    this.camLocal.copy(ctx.camera.position).applyMatrix4(this.tmpInv.copy(this.group.matrixWorld).invert());
    let nearest = Infinity;
    S_STARS.forEach((s, i) => {
      const b = this.bodies[i];
      this.orbitPoint(s, this.year, b.group.position);
      const dAu = this.camLocal.distanceTo(b.group.position);
      nearest = Math.min(nearest, dAu / b.radiusAu);
      const on = dAu < b.radiusAu * 4000;
      b.group.visible = on;
      if (!on) return;
      b.star.update(ctx.dt, ctx.elapsed, ctx.camera);
      // The glow leads from afar; the animated surface takes over once the disc is resolved.
      const k = Math.min(Math.max((b.radiusAu / Math.max(dAu, 1e-12) - 0.004) / 0.026, 0), 1);
      b.star.group.visible = k > 0.01;
      b.glow.visible = k < 0.99;
    });
    // At horizon scale the S-star orbits would only cut across the view,
    // and the ray-traced hole replaces the marker glow.
    // Beside a star the orbit lines would only cut across its disc: they fade within ~3000 radii.
    const nearStar = Math.min(Math.max((nearest - 300) / 2700, 0), 1);
    const k = Math.min(Math.max((dist - 0.0002) / 0.002, 0), 1) * nearStar;
    for (const l of this.orbitLines) {
      l.material.opacity = (l.userData.opacity as number) * k;
      l.visible = k > 0.01;
    }
    this.marker.visible = dist > 0.0008;
  }
}

/** Card text for an S-star: what it is (measured or estimated), its orbit, and its closest pass. */
function sStarFact(s: SStar): string {
  const n = (x: number, d = 0) => x.toLocaleString(locale, { maximumFractionDigits: d });
  const aAu = s.a * R0_PC;
  const peri = aAu * (1 - s.e);
  // Vis-viva at periapsis: v = sqrt(GM (1 + e) / r_p).
  const GM = 1.32712440018e11 * SGR_A_MASS_SUN; // km³/s²
  const vPeri = Math.sqrt((GM * (1 + s.e)) / (peri * KM_PER_AU));
  const rsAu = (SGR_A_MASS_SUN * RS_KM_PER_SUN) / KM_PER_AU;
  // The shadow (≈ 5.2 Rs across) seen from periapsis.
  const shadowDeg = ((5.2 * rsAu) / peri) * (180 / Math.PI);
  const what = s.measured
    ? tx`${s.spec} tayf türünde genç, sıcak bir yıldız (spektroskopi: ${n(s.tempK)} K, ${n(s.massSun, 1)} M☉, ≈ ${n(s.radiusSun, 1)} R☉; Habibi vd. 2017). Gözle mavi-beyaz görünürdü.`
    : tx`Tahmini: ${s.spec} — erken tür (B) bir anakol yıldızı; K parlaklığı ${n(s.kMag, 1)} ve 8,25 kpc uzaklıktan ≈ ${n(s.tempK)} K, ${n(s.radiusSun, 1)} R☉, ${n(s.massSun, 1)} M☉ çıkar. Mavi-beyaz.`;
  const orbit = tx`Yörünge: ${n(s.P, 1)} yıl, dışmerkezlik ${n(s.e, 3)}; en yakın geçişte kara deliğe ${n(peri)} AU (${n(peri / rsAu)} Schwarzschild yarıçapı), hız ${n(vPeri)} km/s (ışığın %${n((vPeri / 299_792.458) * 100, 1)}'i).`;
  const view = tx`Oradan bakılsa kara deliğin gölgesi ${shadowDeg >= 0.1 ? `${n(shadowDeg, 2)}°` : `${n(shadowDeg * 60, 1)}′`} görünürdü.`;
  const extra = s.id === 'S2' ? ' ' + tx("2018 geçişinde kütleçekimsel kırmızıya kayma (GRAVITY 2018) ve 2020'de yörüngenin Schwarzschild yalpalaması (tur başına 12′) ölçüldü; Nobel 2020.") : '';
  return `${what} ${orbit} ${view}${extra}`;
}
