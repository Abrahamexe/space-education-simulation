import { Group, Vector3 } from 'three';
import type { Facts } from '../config/deepsky';
import { galacticToScene } from '../physics/frames';
import { Random } from '../utils/random';
import { tx } from '../i18n/core.ts';
import { GAL, makePoints } from './GalaxyModel';

const DEG = Math.PI / 180;

/**
 * The Milky Way's large structures, drawn as glowing point clouds at their measured places:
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

interface Cloud {
  pos: number[];
  col: number[];
  size: number[];
}

function cloud(): Cloud {
  return { pos: [], col: [], size: [] };
}

function put(c: Cloud, p: Vector3, color: readonly [number, number, number], size: number, k = 1): void {
  c.pos.push(p.x, p.y, p.z);
  c.col.push(color[0] * k, color[1] * k, color[2] * k);
  c.size.push(size);
}

/** Catmull-Rom through points (closed = false), t in [0, 1]. */
function spline(pts: readonly Vector3[], t: number, out = new Vector3()): Vector3 {
  const n = pts.length - 1;
  const f = Math.min(Math.max(t, 0), 1) * n;
  const i = Math.min(Math.floor(f), n - 1);
  const u = f - i;
  const p0 = pts[Math.max(i - 1, 0)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(i + 2, n)];
  const u2 = u * u;
  const u3 = u2 * u;
  for (const k of ['x', 'y', 'z'] as const) {
    out[k] = 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3);
  }
  return out;
}

export class GalaxyStructures {
  readonly group = new Group();
  readonly defs: StructureDef[] = [];
  private readonly parts: { def: StructureDef; pts: ReturnType<typeof makePoints>; gain: number }[] = [];
  /** The layer switch (V). */
  on = true;
  /** A structure picked in the menu shows whatever the zoom. */
  picked: string | null = null;

  constructor() {
    const rnd = new Random(0x57c7);
    const g = () => rnd.gaussian();
    const tmp = new Vector3();
    const add = (def: StructureDef, c: Cloud, gain: number) => {
      const pts = makePoints(c.pos, c.col, c.size, { brightness: gain, nearFade: def.framePc * 0.02, minPx: 1.2, maxPx: 6, soft: 'haze', cloudPc: def.framePc * 0.03 });
      pts.renderOrder = 3;
      this.group.add(pts);
      this.defs.push(def);
      this.parts.push({ def, pts, gain });
    };

    // ---- Local Bubble: Zucker et al. 2022 (Nature 601, 334) — a ~1000 ly cavity of hot gas whose
    // dusty walls hold every nearby star-forming cloud; it opens into chimneys above and below.
    {
      const c = cloud();
      for (let i = 0; i < 7000; i++) {
        const u = rnd.next() * 2 - 1;
        const th = rnd.next() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        // Lumpy wall: radius varies with direction; thinner towards the poles (the chimney).
        const wob = 1 + 0.18 * Math.sin(3 * th + 1.3) * s + 0.12 * Math.cos(2 * th) + 0.08 * g();
        const r = 165 * wob;
        const z = u * 240 * wob;
        const p = hel(s * Math.cos(th) * r - 20, s * Math.sin(th) * r + 15, z);
        put(c, p, [1.0, 0.62, 0.42], 5, Math.abs(u) > 0.8 ? 0.35 : 1);
      }
      add(
        {
          id: 'localbubble',
          name: tx('Yerel Kabarcık'),
          short: tx('Yerel Kabarcık'),
          label: hel(-20, 15, 260),
          framePc: 1100,
          range: [120, 6000],
          distPc: 0,
          facts: {
            type: tx('Güneş’i saran sıcak gaz kabarcığı · ~1.000 ışık yılı'),
            stats: [
              [tx('Oluşumu'), tx('~14 milyon yıl önce, art arda patlayan ~15 süpernova')],
              [tx('İçi'), tx('Seyrek, milyon derecelik gaz')],
            ],
            text: tx('Güneş, süpernovaların oyduğu dev bir boşluğun içinde. Patlamaların ittiği gaz ve toz kabarcığın duvarlarında toplandı; çevremizdeki bütün genç yıldız doğum bölgeleri (Boğa, Yılancı, Kartal…) bu duvarların üzerinde. Yani yakınımızdaki yıldızların doğumunu o eski patlamalar tetikledi.'),
            didYouKnow: tx('Okyanus tabanındaki demir-60 izotopu, Dünya’nın son birkaç milyon yılda yakın süpernovaların küllerinden geçtiğini gösteriyor.'),
          },
        },
        c,
        0.5,
      );
    }

    // ---- Radcliffe Wave: Alves et al. 2020 (Nature 578, 237) — a 2.7 kpc chain of gas clouds,
    // from Canis Major through Orion, Taurus–Perseus and Cepheus to Cygnus, waving ±160 pc out of
    // the plane; Konietzka et al. 2024 found it oscillating. Spine through the named clouds.
    {
      const c = cloud();
      const spine = [hel(-830, -800, -60), hel(-350, -195, -135), hel(-280, 100, -60), hel(-300, 600, 60), hel(-150, 850, 110), hel(70, 800, 20)];
      for (let i = 0; i < 6000; i++) {
        const t = rnd.next();
        spline(spine, t, tmp);
        tmp.addScaledVector(GAL.xs, g() * 45).addScaledVector(GAL.ys, g() * 45).addScaledVector(GAL.n, g() * 18);
        put(c, tmp, [1.0, 0.45, 0.55], 5);
      }
      add(
        {
          id: 'radcliffe',
          name: tx('Radcliffe Dalgası'),
          short: tx('Radcliffe Dalgası'),
          label: spline(spine, 0.5, new Vector3()),
          framePc: 3200,
          range: [400, 20_000],
          distPc: 400,
          facts: {
            type: tx('Dalgalanan gaz bulutu zinciri · 2020’de bulundu'),
            stats: [
              [tx('Uzunluk'), tx('~9.000 ışık yılı')],
              [tx('Dalga yüksekliği'), tx('±500 ışık yılı')],
            ],
            text: tx('Güneş’e en yakın yıldız doğum bulutları (Orion, Boğa, Perseus, Kepheus, Kuğu) gelişigüzel dağılmamış: dalgalı tek bir şerit üzerinde diziliyorlar. Gaia’nın yıldız uzaklıklarıyla bulundu. 2024’te bulutların bu dalga boyunca aşağı yukarı salındığı, yani dalganın gerçekten “dalgalandığı” gösterildi.'),
            didYouKnow: tx('Adını, keşfi yapan ekibin çalıştığı Harvard’daki Radcliffe Enstitüsü’nden alıyor.'),
          },
        },
        c,
        0.55,
      );
    }

    // ---- Gould Belt: Gould 1879; ring of young stars ~ 20° to the plane, centred ~ 100 pc away
    // towards l ≈ 180° (semi-axes ~ 350 × 250 pc). Now read largely as the Radcliffe Wave and the
    // Split seen in projection.
    {
      const c = cloud();
      const centre = hel(-110, -25, 0);
      const ax = hel(Math.cos(110 * DEG), Math.sin(110 * DEG), 0).normalize();
      const ay = new Vector3().crossVectors(GAL.n, ax).normalize();
      const tilt = 20 * DEG;
      const by = ay.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(GAL.n, Math.sin(tilt));
      for (let i = 0; i < 2800; i++) {
        const th = rnd.next() * Math.PI * 2;
        const r = 1 + 0.12 * g();
        tmp.copy(centre).addScaledVector(ax, Math.cos(th) * 350 * r).addScaledVector(by, Math.sin(th) * 250 * r).addScaledVector(GAL.n, g() * 15);
        put(c, tmp, [0.72, 0.82, 1.0], 4);
      }
      add(
        {
          id: 'gouldbelt',
          name: tx('Gould Kuşağı'),
          short: tx('Gould Kuşağı'),
          label: tmp.copy(centre).addScaledVector(ax, 380).clone(),
          framePc: 1500,
          range: [250, 8000],
          distPc: 110,
          facts: {
            type: tx('Genç yıldızlardan eğik bir halka (görünüşte)'),
            stats: [
              [tx('Eğim'), tx('Galaksi düzlemine ~20°')],
              [tx('Tanımlanışı'), tx('1879, Benjamin Gould')],
            ],
            text: tx('Gökyüzündeki parlak mavi yıldızlar Samanyolu şeridine değil, ona 20° eğik bir çembere diziliyor gibi görünür. Bir buçuk yüzyıl boyunca bunun gerçek bir halka olduğu düşünüldü. Gaia’nın üç boyutlu haritası, halkanın büyük ölçüde Radcliffe Dalgası ile başka bir bulut şeridinin aynı açıdan üst üste görünmesi olduğunu gösterdi.'),
          },
        },
        c,
        0.4,
      );
    }

    // ---- Fermi bubbles: Su, Slatyer & Finkbeiner 2010 (ApJ 724, 1044) — two gamma-ray lobes
    // reaching ~ 8 kpc (25 000 ly) above and below the centre; eROSITA bubbles (Predehl et al. 2020)
    // are their larger X-ray shells.
    {
      const c = cloud();
      for (const side of [1, -1]) {
        for (let i = 0; i < 9000; i++) {
          // A round lobe (ellipsoid shell, centre 4.6 kpc up, reaching 8 kpc) on a narrow neck that
          // rises from the centre. Points facing sideways brighter (limb), so the shell reads as a bubble.
          const th = rnd.next() * Math.PI * 2;
          let w: number;
          let z: number;
          if (rnd.next() < 0.85) {
            const u = rnd.next() * 2 - 1;
            w = 3300 * Math.sqrt(1 - u * u);
            z = 4600 + 3400 * u;
          } else {
            const t = rnd.next();
            z = t * 1500;
            w = 200 + t * 1600;
          }
          w *= 1 + 0.04 * g();
          tmp.copy(GAL.centre)
            .addScaledVector(GAL.xs, Math.cos(th) * w)
            .addScaledVector(GAL.ys, Math.sin(th) * w)
            .addScaledVector(GAL.n, side * z);
          put(c, tmp, [0.78, 0.55, 1.0], 70, 0.5 + 0.5 * Math.abs(Math.sin(th)));
        }
      }
      add(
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
        c,
        0.35,
      );
    }

    // ---- Smith Cloud: Lockman et al. 2008 (ApJL 679, L21), Fox et al. 2016 — a ~ 3 kpc long
    // comet-shaped hydrogen cloud at l = 39°, b = −13°, 12.4 kpc away, falling into the disc in
    // ~ 30 Myr; its head points towards the plane.
    {
      const c = cloud();
      const head = lbd(38.7, -13.2, 12_400);
      const dir = GAL.n.clone().multiplyScalar(-1).addScaledVector(head.clone().sub(GAL.centre).normalize(), 0.3).normalize();
      const side = new Vector3().crossVectors(dir, GAL.n).normalize();
      const up = new Vector3().crossVectors(side, dir).normalize();
      for (let i = 0; i < 3000; i++) {
        const t = Math.pow(rnd.next(), 1.6);
        const w = 250 + 450 * t;
        tmp.copy(head).addScaledVector(dir, t * 3000).addScaledVector(side, g() * w).addScaledVector(up, g() * w * 0.6);
        put(c, tmp, [0.55, 0.85, 1.0], 40, 1 - 0.6 * t);
      }
      add(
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
        c,
        0.4,
      );
    }

    // ---- Sagittarius stream: Majewski et al. 2003 (ApJ 599, 1082), orbital pole (l, b) ≈ (274°,
    // −14°); the dwarf, being torn apart, trails leading and trailing arms that wrap the Galaxy on a
    // nearly polar orbit, 20-100 kpc out (simplified to a widening loop).
    {
      const c = cloud();
      const pole = galacticToScene(273.8 * DEG, -13.5 * DEG).normalize();
      const sgr = lbd(5.61, -14.09, 26_500).sub(GAL.centre);
      const u = sgr.clone().addScaledVector(pole, -sgr.dot(pole)).normalize();
      const v = new Vector3().crossVectors(pole, u).normalize();
      const r0 = sgr.length();
      for (let i = 0; i < 11_000; i++) {
        // Leading arm ahead (φ > 0), trailing behind; each about one and a half wraps.
        const phi = (rnd.next() * 2 - 1) * 1.4 * Math.PI;
        const r = r0 * (1 + 0.9 * (0.5 - 0.5 * Math.cos(phi)) + 0.35 * Math.abs(phi) / Math.PI) * (1 + 0.06 * g());
        tmp.copy(GAL.centre).addScaledVector(u, Math.cos(phi) * r).addScaledVector(v, Math.sin(phi) * r).addScaledVector(pole, g() * 1500);
        put(c, tmp, [1.0, 0.82, 0.55], 220, 1 - 0.5 * Math.abs(phi) / (1.4 * Math.PI));
      }
      const far = r0 * 1.9;
      add(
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
        c,
        0.25,
      );
    }

    // ---- Magellanic Stream: Mathewson et al. 1974; Nidever et al. 2008, 2010 — neutral hydrogen
    // trailing the Magellanic Clouds over 200° of sky through the south Galactic pole, plus the
    // Leading Arm ahead of them. Path from published H I maps; distance ~ 50-90 kpc (approximate).
    {
      const c = cloud();
      const trail = [
        lbd(302, -44, 60_000),
        lbd(300, -58, 63_000),
        lbd(285, -72, 68_000),
        lbd(220, -85, 74_000),
        lbd(120, -78, 80_000),
        lbd(95, -62, 86_000),
        lbd(88, -45, 90_000),
      ];
      const lead = [lbd(285, -30, 50_000), lbd(292, -12, 46_000), lbd(298, 8, 42_000), lbd(300, 25, 40_000)];
      for (const [path, n, w] of [[trail, 9000, 3500], [lead, 2500, 2500]] as const) {
        for (let i = 0; i < n; i++) {
          const t = rnd.next();
          spline(path, t, tmp);
          tmp.x += g() * w;
          tmp.y += g() * w;
          tmp.z += g() * w;
          put(c, tmp, [0.55, 0.85, 1.0], 350, path === trail ? 1 - 0.5 * t : 0.7);
        }
      }
      add(
        {
          id: 'magstream',
          name: tx('Macellan akıntısı'),
          short: tx('Macellan akıntısı'),
          label: spline(trail, 0.45, new Vector3()),
          framePc: 220_000,
          range: [30_000, 1_000_000],
          distPc: 70_000,
          facts: {
            type: tx('Macellan Bulutları’ndan çekilen dev gaz kuyruğu'),
            stats: [
              [tx('Gökyüzünde'), tx('200°’den uzun')],
              [tx('Gaz'), tx('~1 milyar Güneş kütlesi')],
            ],
            text: tx('Büyük ve Küçük Macellan Bulutu birbirinin ve Samanyolu’nun çevresinde dolanırken gazlarını geride bırakıyor. Bu hidrojen kuyruğu, radyo teleskoplarında güney gökyüzünün yarısını kaplar; önde ise “Öncü Kol” uzanır. Gazın bir kısmı ileride Samanyolu’na yağıp yeni yıldızlara dönüşecek.'),
          },
        },
        c,
        0.2,
      );
    }
  }

  /** zoom: camera → pivot distance (pc). */
  update(zoom: number): void {
    for (const { def, pts, gain } of this.parts) {
      const [a, b] = def.range;
      const fadeIn = Math.min(1, Math.max(0, (zoom - a * 0.7) / (a * 0.6)));
      const fadeOut = 1 - Math.min(1, Math.max(0, (zoom - b * 0.6) / (b * 0.4)));
      let k = this.on ? fadeIn * fadeOut : 0;
      if (this.picked === def.id) k = Math.max(k, 1);
      pts.material.uniforms.uBrightness.value = gain * k;
      pts.visible = k > 0.003;
    }
  }
}
