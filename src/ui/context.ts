import type { Loader } from '../core/Loader';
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
import type { Vector3 } from 'three';
import type { EventCard, Events } from './Events';
import type { SearchItem } from './Search';
import type { TrueScale } from './stage';

export interface Pin {
  name: string;
  color: string;
  /** Its absolute position, or null while there is none. */
  at: (out: Vector3) => Vector3 | null;
  /** What a click on the name does. */
  go?: () => void;
}

/** A list of the left menu whose rows set up a scene: search finds them, and a link can bring one back. */
export interface StagedList {
  searchItems(): SearchItem[];
  readonly currentId: string | null;
  readonly currentTitle: string | null;
  /** Shows what the id stands for; false if it is not one of its own. */
  open(id: string): boolean;
}

/** What UI components may talk to. */
export interface UiContext {
  engine: Engine;
  loader: Loader;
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
  /** Plays the opening tour again. */
  tour?: () => void;
  /** The left menu's lists that set a scene of their own (events, orbiters, asteroids, space weather). */
  staged?: readonly StagedList[];
  /** A name of its own in the scene, for what is no body here; null takes it away. */
  pin?: (id: string, pin: Pin | null) => void;
  /** Raises the picture's middle (CSS px) over a band along the bottom. */
  viewLift?: (px: number) => void;
  /** Only these bodies are named (a scene of a few things); null: all again. */
  nameOnly?: (ids: readonly string[] | null) => void;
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
