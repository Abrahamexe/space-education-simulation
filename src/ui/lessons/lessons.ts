import { tx } from '../../i18n/core.ts';
import type { Engine } from '../../core/Engine';
import type { Navigator } from '../../core/Navigator';
import type { ViewSwitch } from '../../core/ViewSwitch';
import type { GalaxyView } from '../../galaxy/GalaxyView';
import type { UniverseView } from '../../universe/UniverseView';
import type { DrillItem } from '../DrillMenu';
import type { LessonDef } from './LessonView';

/** What a lesson played in the app's own views needs of it. */
export interface LessonApp {
  engine: Engine;
  views: ViewSwitch;
  nav: Navigator;
  galaxy: GalaxyView;
  universe: UniverseView;
}
let app: LessonApp;
export const setLessonApp = (a: LessonApp): void => void (app = a);
export const lessonApp = (): LessonApp => app;

/** The lessons of the left menu ("Dersler"), from basic to complex, made anew one by one (config/lessons.ts holds the old ones). */
export interface LessonEntry {
  id: string;
  title: string;
  note: string;
  /** Place of the map it is about: its card opens the lesson too. */
  place?: string;
  load: () => Promise<LessonDef>;
}

export const LESSON_LIST: readonly LessonEntry[] = [
  {
    id: 'ladder',
    title: tx('Uzaklık merdiveni'),
    note: tx('Bir yıldızın kaymasından evrenin genişlemesine: beş basamak'),
    load: async () => (await import('./ladder')).LADDER,
  },
  {
    id: 'light',
    title: tx('Işıktan okumak'),
    note: tx('Bir tayftan sıcaklık, madde ve hız: dört adım'),
    load: async () => (await import('./light')).LIGHT,
  },
  {
    id: 'stars',
    title: tx('Bir yıldızın hayatı'),
    note: tx('Bir buluttan kara deliğe: altı durak'),
    load: async () => (await import('./stars')).STARS,
  },
  {
    id: 'planets',
    title: tx('Ötegezegen bulmak'),
    note: tx('Sallanan ve kararan yıldızlardan bir gezegenin boyu ve kütlesi'),
    load: async () => (await import('./planets')).PLANETS,
  },
  {
    id: 'hole',
    title: tx('Kara deliği tartmak'),
    note: tx('S2 yıldızının yörüngesinden 4 milyon Güneş'),
    load: async () => (await import('./hole')).HOLE,
  },
  {
    id: 'halo',
    title: tx('M33’ün dönüşü'),
    note: tx('Yıldızlar neden bu kadar hızlı: karanlık madde'),
    place: 'lg-Üçgen (M33)',
    load: async () => (await import('./halo')).HALO,
  },
  {
    id: 'bullet',
    title: tx('Mermi Kümesi çarpışması'),
    note: tx('Gaz takılıyor, karanlık madde geçip gidiyor: beş adım'),
    place: 'bullet',
    load: async () => (await import('./bullet')).BULLET,
  },
  {
    id: 'expansion',
    title: tx('Genişleyen evren'),
    note: tx('1.580 süpernovadan evrenin içeriği ve yaşı'),
    load: async () => (await import('./expansion')).EXPANSION,
  },
  {
    id: 'sound',
    title: tx('İlk ses dalgaları'),
    note: tx('Galaksilerin dizilişinde kalan bir cetvel'),
    load: async () => (await import('./sound')).SOUND,
  },
  {
    id: 'web',
    title: tx('Kozmik ağ'),
    note: tx('Düz bir evrenden bugünkü ağa: üç adım'),
    load: async () => (await import('./web')).WEB,
  },
];

export async function openLesson(id: string): Promise<void> {
  const entry = LESSON_LIST.find((l) => l.id === id);
  if (!entry) return;
  const [{ LessonView }, def] = await Promise.all([import('./LessonView'), entry.load()]);
  new LessonView(entry.title, def);
}

/** The heading in the left menu of every view. */
export const lessonsItem = (): DrillItem => ({
  id: 'lessons',
  title: tx('Dersler'),
  count: LESSON_LIST.length,
  hint: tx('Adım adım, denklemleri ve sorularıyla sahneler'),
  fill: () => [{ rows: LESSON_LIST.map((l) => ({ name: l.title, note: l.note, run: () => void openLesson(l.id) })) }],
});
