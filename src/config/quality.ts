/**
 * Quality presets. The active preset is chosen at start-up from a
 * quick device heuristic and can be changed at runtime; an FPS governor
 * steps it down when the frame rate stays low (core/QualityManager.ts).
 */

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

/** Antialiasing: 0–1 FXAA (one pass), 2–3 SMAA high / ultra (SMAAPreset). */
export type AntialiasLevel = 0 | 1 | 2 | 3;

export interface QualityPreset {
  /** Cap on devicePixelRatio. */
  pixelRatio: number;
  /**
   * Fraction of the canvas resolution the scene renders at. Kept at 1: an
   * upscaled image reads as "blurry", which costs more than it saves.
   * Savings come from pixel-ratio caps, bloom depth, AA and counts instead.
   */
  renderScale: number;
  antialias: AntialiasLevel;
  bloomLevels: number;
  asteroids: number;
  kuiper: number;
  stars: number;
  /** Load high-resolution textures when approaching a body. */
  highResTextures: boolean;
  /** 8K surface maps when a planet fills the view. */
  closeTextures: boolean;
  /** Milky Way volume: share of the screen's resolution and steps a frame (both settle over frames). */
  volume: { scale: number; maxMp: number; steps: number };
  /** The Milky Way behind an object inside it, made once: width of the sky, passes, rows a frame. */
  sky: { width: number; passes: number; rows: number };
  /** Ray-marched gas (core/LowRes.ts): share of the screen's resolution. */
  gas: number;
  /** Nebulae and galaxies as bodies: steps along each line of sight. */
  bodySteps: number;
  /** Black-hole ray march: step as a fraction of the radius. */
  lensStep: number;
  /** Cosmic-web time-lapse: points of dark matter. */
  simPoints: 300_000 | 600_000 | 1_000_000 | 1_600_000;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: { pixelRatio: 1, renderScale: 1, antialias: 0, bloomLevels: 5, asteroids: 4000, kuiper: 1500, stars: 4000, highResTextures: false, closeTextures: false, volume: { scale: 0.34, maxMp: 0.17, steps: 40 }, sky: { width: 1536, passes: 5, rows: 64 }, gas: 0.36, bodySteps: 36, lensStep: 0.13, simPoints: 300_000 },
  medium: { pixelRatio: 1.25, renderScale: 1, antialias: 1, bloomLevels: 6, asteroids: 8000, kuiper: 2500, stars: 6000, highResTextures: true, closeTextures: false, volume: { scale: 0.45, maxMp: 0.3, steps: 48 }, sky: { width: 2048, passes: 6, rows: 64 }, gas: 0.42, bodySteps: 52, lensStep: 0.1, simPoints: 600_000 },
  high: { pixelRatio: 2, renderScale: 1, antialias: 2, bloomLevels: 8, asteroids: 14000, kuiper: 4000, stars: 9000, highResTextures: true, closeTextures: true, volume: { scale: 0.52, maxMp: 0.42, steps: 48 }, sky: { width: 3072, passes: 8, rows: 48 }, gas: 0.5, bodySteps: 60, lensStep: 0.07, simPoints: 1_000_000 },
  ultra: { pixelRatio: 2, renderScale: 1, antialias: 3, bloomLevels: 9, asteroids: 20000, kuiper: 6000, stars: 12000, highResTextures: true, closeTextures: true, volume: { scale: 0.8, maxMp: 0.95, steps: 84 }, sky: { width: 4096, passes: 8, rows: 64 }, gas: 0.7, bodySteps: 90, lensStep: 0.07, simPoints: 1_600_000 },
};

export const QUALITY_ORDER: readonly QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
