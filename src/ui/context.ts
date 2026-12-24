import type { Engine } from '../core/Engine';
import type { Navigator } from '../core/Navigator';
import type { Selection } from '../core/Selection';
import type { ScaleTransition } from '../core/ScaleTransition';
import type { QualityManager } from '../core/QualityManager';
import type { SolarSystem } from '../bodies/SolarSystem';
import type { GalacticMotion } from '../bodies/GalacticMotion';
import type { ViewSwitch } from '../core/ViewSwitch';
import type { Playground } from '../playground/Playground';
import type { SpacecraftLayer } from '../spacecraft/SpacecraftLayer';
import type { Site } from '../surface/astro';
import type { EventCard, Events } from './Events';
import type { Orbiters } from './Orbiters';
import type { TrueScale } from './stage';

/** What UI components may talk to. */
export interface UiContext {
  engine: Engine;
  system: SolarSystem;
  galactic: GalacticMotion;
  views: ViewSwitch;
  selection: Selection;
  nav: Navigator;
  scaleTransition: ScaleTransition;
  quality: QualityManager;
  playground?: Playground;
  spacecraft?: SpacecraftLayer;
  /** Into the spacecraft mode and to this craft (search). */
  openCraft?: (id: string) => void;
  /** Sky events: the left menu's list, the date panel and search start them. */
  events?: Events;
  /** What circles the Earth: the left menu's list and search start it. */
  orbiters?: Orbiters;
  /** Keeps the true scale while something scientific is shown. */
  trueScale?: TrueScale;
  /** To a region (Lagrange points, belts, heliosphere) from search. */
  openRegion?: (id: string) => void;
  /** Puts an event's card in the place of its body's; null brings the body's back. */
  showEvent?: (card: EventCard | null) => void;
  /** A line at the top of the screen for a few seconds. */
  notice?: (text: string) => void;
  /** The present view as a link, and as a picture (every view's menu offers them). */
  share?: { copyLink: () => void; photo: () => void };
  /** Where the observer stands (the sky view's place). */
  place: () => { site: Site; name: string; offsetMin: (d: Date) => number };
  /** The "Katmanlar" panels of the other views; each shows in its own view. */
  viewLayers: readonly HTMLElement[];
}
