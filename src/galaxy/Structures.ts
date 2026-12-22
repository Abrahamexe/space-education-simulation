import { CatmullRomCurve3, Group, Matrix4, Vector3, Vector4, type PerspectiveCamera } from 'three';
import type { Facts } from '../config/deepsky';
import { galacticToScene } from '../physics/frames';
import { Random } from '../utils/random';
import { tx } from '../i18n/core.ts';
import { beyondDisc, GAL } from './GalaxyModel';
import { GasBody } from './objects/GasBody';
import { StarDots } from './objects/StarDots';

const DEG = Math.PI / 180;
const SHAPE_NOTE = tx('Yeri ve boyu ölçümlerden; ince dokusu temsilîdir.');

/**
 * The Milky Way's large structures, drawn as bodies of gas and stars at their measured places:
 * the Local Bubble round the Sun, the Radcliffe Wave and the Gould Belt nearby, the Fermi
 * bubbles over the centre, the Smith Cloud falling in, and the Sagittarius and Magellanic
 * streams in the halo. Shapes are simplified from the papers cited at each one; positions and
 * sizes are theirs. Each fades in only over the zoom range where it reads as a whole.
 */
export interface StructureDef {
  id: string;
  name: string;
  short: string;
  facts: Facts;
  /** Where the label and the camera's aim sit (scene pc). */
  label: Vector3;
  framePc: number;
  /** What the camera looks at, where that is not the label, and the side it comes from. */
  aim?: Vector3;
  viewDir?: Vector3;
  /** Zoom range (pc) in which the cloud and its label show. */
  range: readonly [number, number];
  /** Distance from the Sun for the card and the menu (pc). */
  distPc: number;
}

/** Heliocentric galactic cartesian (pc: x to the centre, y to l = 90°, z to the north pole) → scene. */
function hel(x: number, y: number, z: number, out = new Vector3()): Vector3 {
  return out.set(0, 0, 0).addScaledVector(GAL.xs, -x).addScaledVector(GAL.ys, y).addScaledVector(GAL.n, z);
}

/** Galactic l, b (deg) and distance (pc) from the Sun → scene. */
function lbd(l: number, b: number, d: number, out = new Vector3()): Vector3 {
  return galacticToScene(l * DEG, b * DEG, out).multiplyScalar(d);
}

/** A smooth line through `pts` as the spine of a body placed at `at` in the galactic frame, in units of `unit` pc. */
function spineOf(pts: readonly Vector3[], n: number, at: Vector3, unit: number): Vector4[] {
  return new CatmullRomCurve3([...pts]).getPoints(n - 1).map((p) => {
    p.sub(at).divideScalar(unit);
    return new Vector4(-p.dot(GAL.xs), p.dot(GAL.ys), p.dot(GAL.n), 0);
  });
}

export class GalaxyStructures {
  readonly group = new Group();
  readonly defs: StructureDef[] = [];
  private readonly parts: { def: StructureDef; bodies: GasBody[]; stars: StarDots | null; k: number }[] = [];
  /** The layer switch (V). */
  on = true;
  /** A structure picked in the menu shows whatever the zoom. */
  picked: string | null = null;
  /** The one under the pointer in the menu or by its label: brighter. */
  hover: string | null = null;

  /** The streams round the Galaxy do not turn with its disc: carried back as the view follows it. */
  turnBack(m: Matrix4): void {
    for (const p of this.parts) {
      if (p.def.id !== 'magstream' && p.def.id !== 'sgrstream') continue;
      for (const b of p.bodies) b.mesh.applyMatrix4(m);
      p.def.label.applyMatrix4(m);
      p.def.aim?.applyMatrix4(m);
    }
  }

  constructor() {
    const rnd = new Random(0x57c7);
    const toCentre = GAL.xs.clone().negate();
    const add = (def: StructureDef, bodies: GasBody[], stars: StarDots | null = null) => {
      for (const b of bodies) this.group.add(b.mesh);
      if (stars) this.group.add(stars.points);
      this.defs.push(def);
      this.parts.push({ def, bodies, stars, k: 0 });
    };
    // Drawn as thin gas in the disc's volume (volume.frag), so the disc can stand in front of them.
    const addGas = (def: StructureDef) => {
      this.defs.push(def);
      this.parts.push({ def, bodies: [], stars: null, k: 0 });
    };

    // ---- Local Bubble: Zucker et al. 2022 (Nature 601, 334) — a ~1000 ly cavity of hot gas whose
    // dusty walls hold every nearby star-forming cloud; it opens into chimneys above and below.
    {
      const centre = hel(-20, 15, 0);
      const body = new GasBody({ model: 'bubble', half: [1.75, 1.75, 1.9], unit: 165, gain: 0.62 }).place(centre, toCentre, GAL.ys, GAL.n);
      add(
        {
          id: 'localbubble',
          name: tx('Yerel Kabarcık'),
          short: tx('Yerel Kabarcık'),
          label: hel(-20, 15, 260),
          aim: centre.clone(),
          viewDir: hel(-0.5, -0.75, 0.45).normalize(),
          framePc: 760,
          range: [120, 6000],
          distPc: 0,
          facts: {
            type: tx('Güneş’i saran sıcak gaz kabarcığı · ~1.000 ışık yılı'),
            stats: [
              [tx('Oluşumu'), tx('~14 milyon yıl önce, art arda patlayan ~15 süpernova')],
              [tx('İçi'), tx('Seyrek, milyon derecelik gaz')],
            ],
            text: tx('Güneş, süpernovaların oyduğu dev bir boşluğun içinde. Patlamaların ittiği gaz ve toz kabarcığın duvarlarında toplandı; çevremizdeki bütün genç yıldız doğum bölgeleri (Boğa, Yılancı, Kartal…) bu duvarların üzerinde. Yani yakınımızdaki yıldızların doğumunu o eski patlamalar tetikledi.') + ' ' + SHAPE_NOTE,
            didYouKnow: tx('Okyanus tabanındaki demir-60 izotopu, Dünya’nın son birkaç milyon yılda yakın süpernovaların küllerinden geçtiğini gösteriyor.'),
          },
        },
        [body],
      );
    }

    // ---- Radcliffe Wave: Alves et al. 2020 (Nature 578, 237) — a 2.7 kpc chain of gas clouds,
    // from Canis Major through Orion, Taurus–Perseus and Cepheus to Cygnus, waving ±160 pc out of
    // the plane; Konietzka et al. 2024 found it oscillating. Spine through the named clouds.
    {
      const spine = [hel(-830, -800, -60), hel(-350, -195, -135), hel(-280, 100, -60), hel(-300, 600, 60), hel(-150, 850, 110), hel(70, 800, 20)];
      const at = hel(-300, 0, 0);
      const body = new GasBody({ model: 'clouds', half: [0.95, 1.15, 0.45], unit: 1000, points: spineOf(spine, 16, at, 1000) }).place(at, toCentre, GAL.ys, GAL.n);
      add(
        {
          id: 'radcliffe',
          name: tx('Radcliffe Dalgası'),
          short: tx('Radcliffe Dalgası'),
          label: hel(-290, 330, 0),
          aim: hel(-300, 60, 0),
          viewDir: hel(-0.75, 0.1, 0.62).normalize(),
          framePc: 2100,
          range: [400, 20_000],
          distPc: 400,
          facts: {
            type: tx('Dalgalanan gaz bulutu zinciri · 2020’de bulundu'),
            stats: [
              [tx('Uzunluk'), tx('~9.000 ışık yılı')],
              [tx('Dalga yüksekliği'), tx('±500 ışık yılı')],
            ],
            text: tx('Güneş’e en yakın yıldız doğum bulutları (Orion, Boğa, Perseus, Kepheus, Kuğu) gelişigüzel dağılmamış: dalgalı tek bir şerit üzerinde diziliyorlar. Gaia’nın yıldız uzaklıklarıyla bulundu. 2024’te bulutların bu dalga boyunca aşağı yukarı salındığı, yani dalganın gerçekten “dalgalandığı” gösterildi.') + ' ' + SHAPE_NOTE,
            didYouKnow: tx('Adını, keşfi yapan ekibin çalıştığı Harvard’daki Radcliffe Enstitüsü’nden alıyor.'),
          },
        },
        [body],
      );
    }

    // ---- Gould Belt: Gould 1879; ring of young stars ~ 20° to the plane, centred ~ 100 pc away
    // towards l ≈ 180° (semi-axes ~ 350 × 250 pc). Now read largely as the Radcliffe Wave and the
    // Split seen in projection.
    {
      const centre = hel(-110, -25, 0);
      const ax = hel(Math.cos(110 * DEG), Math.sin(110 * DEG), 0).normalize();
      const ay = new Vector3().crossVectors(GAL.n, ax).normalize();
      const tilt = 20 * DEG;
      const by = ay.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(GAL.n, Math.sin(tilt));
      const bz = new Vector3().crossVectors(ax, by);
      const body = new GasBody({ model: 'ring', half: [1.5, 1.25, 0.35], unit: 350 }).place(centre, ax, by, bz);
      // Its young stars, in loose associations round the ring (places drawn at random).
      const list: number[][] = [];
      for (let i = 0; i < 420; i++) {
        const th = (Math.floor(rnd.next() * 9) / 9) * 2 * Math.PI + rnd.gaussian() * 0.13 + (rnd.next() < 0.4 ? rnd.next() * 2 * Math.PI : 0);
        const r = 350 * (1 + 0.08 * rnd.gaussian());
        const p = centre.clone().addScaledVector(ax, Math.cos(th) * r).addScaledVector(by, (Math.sin(th) * r) / 1.4).addScaledVector(bz, rnd.gaussian() * 14);
        list.push([p.x, p.y, p.z, 0.62 + 0.2 * rnd.next(), 0.76 + 0.1 * rnd.next(), 1, Math.pow(rnd.next(), 6)]);
      }
      const stars = new StarDots(list, 34, 700);
      add(
        {
          id: 'gouldbelt',
          name: tx('Gould Kuşağı'),
          short: tx('Gould Kuşağı'),
          label: centre.clone().addScaledVector(ax, 380),
          aim: centre.clone(),
          viewDir: hel(-0.6, -0.5, 0.6).normalize(),
          framePc: 900,
          range: [250, 8000],
          distPc: 110,
          facts: {
            type: tx('Genç yıldızlardan eğik bir halka (görünüşte)'),
            stats: [
              [tx('Eğim'), tx('Galaksi düzlemine ~20°')],
              [tx('Tanımlanışı'), tx('1879, Benjamin Gould')],
            ],
            text: tx('Gökyüzündeki parlak mavi yıldızlar Samanyolu şeridine değil, ona 20° eğik bir çembere diziliyor gibi görünür. Bir buçuk yüzyıl boyunca bunun gerçek bir halka olduğu düşünüldü. Gaia’nın üç boyutlu haritası, halkanın büyük ölçüde Radcliffe Dalgası ile başka bir bulut şeridinin aynı açıdan üst üste görünmesi olduğunu gösterdi.') + ' ' + SHAPE_NOTE,
          },
        },
        [body],
        stars,
      );
    }

    // ---- Fermi bubbles: Su, Slatyer & Finkbeiner 2010 (ApJ 724, 1044) — two gamma-ray lobes
    // reaching ~ 8 kpc (25 000 ly) above and below the centre; eROSITA bubbles (Predehl et al. 2020)
    // are their larger X-ray shells.
    {
      addGas(
        {
          id: 'fermibubbles',
          name: tx('Fermi kabarcıkları'),
          short: tx('Fermi kabarcıkları'),
          label: GAL.centre.clone().addScaledVector(GAL.n, 8500),
          framePc: 30_000,
          range: [6000, 400_000],
          distPc: 8200,
          facts: {
            type: tx('Galaksi merkezinden fışkırmış dev kabarcıklar · gama ışını'),
            stats: [
              [tx('Boy'), tx('Her biri ~25.000 ışık yılı')],
              [tx('Keşif'), tx('2010, Fermi uzay teleskobu')],
            ],
            text: tx('Samanyolu’nun merkezinin üstünde ve altında, yalnızca gama ışınında görünen iki dev kabarcık. Birkaç milyon yıl önce Sgr A* kara deliğinin bir anda çok madde yutup patlaması ya da merkezde art arda patlayan yıldızlar tarafından şişirildikleri düşünülüyor. eROSITA X-ışınında onları saran daha büyük iki kabarcık daha gördü.'),
            didYouKnow: tx('Galaksinin kendi kalınlığı yalnızca ~1.000 ışık yılı: kabarcıklar diskin 25 katı yükseğe çıkıyor.'),
          },
        },
      );
    }

    // ---- Smith Cloud: Lockman et al. 2008 (ApJL 679, L21), Fox et al. 2016 — a ~ 3 kpc long
    // comet-shaped hydrogen cloud at l = 39°, b = −13°, 12.4 kpc away, falling into the disc in
    // ~ 30 Myr; its head points towards the plane.
    {
      const head = lbd(38.7, -13.2, 12_400);
      addGas(
        {
          id: 'smithcloud',
          name: tx('Smith Bulutu'),
          short: tx('Smith Bulutu'),
          label: head.clone(),
          framePc: 9000,
          range: [3000, 150_000],
          distPc: 12_400,
          facts: {
            type: tx('Galaksiye düşen hidrojen bulutu'),
            stats: [
              [tx('Kütle'), tx('Birkaç milyon Güneş (gaz)')],
              [tx('Hız'), tx('~300 km/s, diske doğru')],
            ],
            text: tx('Kuyruklu yıldız biçiminde, 10.000 ışık yılı uzunluğunda bir gaz bulutu. Yaklaşık 30 milyon yıl içinde diske çarpacak ve iki milyon Güneş’e yetecek yıldız malzemesi taşıyor. Galaksinin yeni yıldızlar için gerekli gazı nasıl beslendiğinin canlı bir örneği.'),
            didYouKnow: tx('Gökyüzünde olsa görebilseydik, Kartal takımyıldızında dolunayın 30 katı genişliğinde görünürdü.'),
          },
        },
      );
    }

    // ---- Sagittarius stream: Majewski et al. 2003 (ApJ 599, 1082), orbital pole (l, b) ≈ (274°,
    // −14°); the dwarf, being torn apart, trails leading and trailing arms that wrap the Galaxy on a
    // nearly polar orbit, 20-100 kpc out (simplified to a widening loop).
    {
      const pole = galacticToScene(273.8 * DEG, -13.5 * DEG).normalize();
      const sgr = lbd(5.61, -14.09, 26_500).sub(GAL.centre);
      const u = sgr.clone().addScaledVector(pole, -sgr.dot(pole)).normalize();
      const r0 = sgr.length();
      const far = r0 * 1.9;
      addGas(
        {
          id: 'sgrstream',
          name: tx('Yay akıntısı'),
          short: tx('Yay akıntısı'),
          label: GAL.centre.clone().addScaledVector(u, -far),
          framePc: 160_000,
          range: [25_000, 1_000_000],
          distPc: 30_000,
          facts: {
            type: tx('Parçalanan bir cüce galaksinin yıldız kuyrukları'),
            stats: [
              [tx('Kaynağı'), tx('Yay Cüce Gökadası')],
              [tx('Uzanım'), tx('Galaksinin çevresinde 1 turdan fazla')],
            ],
            text: tx('Samanyolu’nun çekimi Yay Cüce Gökadası’nı parçalıyor. Ondan kopan yıldızlar, önde ve arkada iki uzun kuyruk hâlinde galaksinin çevresini sarıyor. Bu kuyrukların biçimi, Samanyolu’nun görünmeyen karanlık madde halesinin biçimini ölçmeye yarıyor.'),
            didYouKnow: tx('Yay Gökadası diskten geçtikçe Samanyolu’nu dalgalandırmış olabilir; Güneş’in çevresindeki bazı yıldız oluşum dalgalarının zamanlaması bu geçişlerle örtüşüyor.'),
          },
        },
      );
    }

    // ---- Magellanic Stream: Mathewson et al. 1974; Nidever et al. 2008, 2010 — neutral hydrogen
    // trailing the Magellanic Clouds over 200° of sky through the south Galactic pole, plus the
    // Leading Arm ahead of them. Path from published H I maps; distance ~ 50-90 kpc (approximate).
    {
      const trail = [
        lbd(285, -30, 50_000),
        lbd(302, -44, 60_000),
        lbd(300, -58, 63_000),
        lbd(285, -72, 68_000),
        lbd(220, -85, 74_000),
        lbd(120, -78, 80_000),
        lbd(95, -62, 86_000),
        lbd(88, -45, 90_000),
      ];
      const lead = [lbd(285, -30, 50_000), lbd(292, -12, 46_000), lbd(298, 8, 42_000), lbd(300, 25, 40_000)];
      const body = (path: Vector3[], at: Vector3, half: [number, number, number], gain: number) =>
        new GasBody({ model: 'stream', half, unit: 50_000, gain, points: spineOf(path, 16, at, 50_000) }).place(at, toCentre, GAL.ys, GAL.n);
      add(
        {
          id: 'magstream',
          name: tx('Macellan akıntısı'),
          short: tx('Macellan akıntısı'),
          label: trail[4].clone(),
          aim: hel(2000, -20_000, -50_000),
          viewDir: hel(-0.6, -0.8, 0.12).normalize(),
          framePc: 185_000,
          range: [30_000, 1_000_000],
          distPc: 70_000,
          facts: {
            type: tx('Macellan Bulutları’ndan çekilen dev gaz kuyruğu'),
            stats: [
              [tx('Gökyüzünde'), tx('200°’den uzun')],
              [tx('Gaz'), tx('~1 milyar Güneş kütlesi')],
            ],
            text: tx('Büyük ve Küçük Macellan Bulutu birbirinin ve Samanyolu’nun çevresinde dolanırken gazlarını geride bırakıyor. Bu hidrojen kuyruğu, radyo teleskoplarında güney gökyüzünün yarısını kaplar; önde ise “Öncü Kol” uzanır. Gazın bir kısmı ileride Samanyolu’na yağıp yeni yıldızlara dönüşecek.') + ' ' + SHAPE_NOTE,
          },
        },
        [body(trail, lbd(285, -72, 60_000), [1.6, 2.2, 1.5], 1), body(lead, hel(17_000, -38_000, -3000), [0.75, 0.75, 0.75], 0.7)],
      );
    }
  }

  /** zoom: camera → pivot distance (pc). */
  update(zoom: number, camera: PerspectiveCamera): void {
    for (const part of this.parts) {
      const { def } = part;
      const [a, b] = def.range;
      const fadeIn = Math.min(1, Math.max(0, (zoom - a * 0.7) / (a * 0.6)));
      const fadeOut = 1 - Math.min(1, Math.max(0, (zoom - b * 0.6) / (b * 0.4)));
      let k = this.on ? fadeIn * fadeOut : 0;
      // Thin and faint until it is the subject.
      if (this.picked === def.id) k = Math.max(k, 1) * 2.4;
      else if (this.hover === def.id) k *= 2;
      // The others step back from the one being looked at.
      else if (this.picked) k *= 0.2;
      part.k += (k - part.k) * 0.12;
      if (Math.abs(k - part.k) < 0.002) part.k = k;
      const show = Math.min(1, part.k / 2.4);
      for (const b of part.bodies) {
        if (def.id === 'magstream') b.mesh.renderOrder = beyondDisc(b.mesh.position, camera.position) ? 0.9 : 2.95;
        b.update(camera, show);
      }
      part.stars?.update(camera, show);
    }
  }

  /** Pixels per unit at distance 1, for the size of the stars. */
  setScale(scale: number): void {
    for (const p of this.parts) if (p.stars) p.stars.points.material.uniforms.uScale.value = scale;
  }

  /** Strength of the gas structures for the volume: Fermi bubbles, Smith Cloud, Sagittarius stream. */
  volumeStrength(out: Vector3): void {
    const k = (id: string) => this.parts.find((p) => p.def.id === id)?.k ?? 0;
    out.set(k('fermibubbles'), k('smithcloud'), k('sgrstream'));
  }
}
