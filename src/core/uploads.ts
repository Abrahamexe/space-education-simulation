import { gpuBudget } from './gpuBudget';
import { Box2, Box3, Data3DTexture, Texture, TextureSource, Vector2, Vector3, type WebGLRenderer } from 'three';

/** Pictures with at least this many pixels go to the graphics card in strips. */
export const STRIPS_FROM = 5e5;
/** Main-thread time one strip may take (ms): small beside a frame, at 144 Hz too. */
const STRIP_MS = 2;
/** Pixels in a strip; follows the machine's measured speed. */
let stripPx = 1.5e5;
const STRIP_LEAST = 5e4;
const STRIP_MOST = 4e5;
/** While someone waits for a place to load, no strip is smaller than this: a few late frames are the lesser evil. */
const STRIP_HURRY = 3e5;
let hurried = 0;
export async function hurry<T>(job: Promise<T>): Promise<T> {
  hurried++;
  try {
    return await job;
  } finally {
    hurried--;
  }
}

/**
 * This thread only hands a strip over; copying it is the graphics process's work, seen here as a late
 * next frame. Then strips get smaller; slowly larger again while frames are on time.
 */
function fitStrip(ms: number, gap: number): void {
  const late = gap > gpuBudget.refresh * 1.5 && gap < 60;
  const k = ms > STRIP_MS ? STRIP_MS / ms : late ? 0.7 : 1.03;
  stripPx = Math.min(STRIP_MOST, Math.max(hurried ? STRIP_HURRY : STRIP_LEAST, stripPx * Math.max(0.4, k)));
}

let queue: Promise<unknown> = Promise.resolve();

/** One frame, or a moment where frames are not coming (a hidden tab). */
export const nextFrame = () =>
  new Promise<void>((ok) => {
    const t = setTimeout(done, 60);
    const r = requestAnimationFrame(done);
    function done() {
      clearTimeout(t);
      cancelAnimationFrame(r);
      ok();
    }
  });

/**
 * Put a picture on the graphics card ahead of the frame that draws it, without holding any frame: an <img>
 * is first turned into an ImageBitmap decoded off the main thread from its file (createImageBitmap(<img>)
 * decodes on it, and so does uploading the <img>), and large ones go over in strips. The texture's image is
 * then upside down in memory: read its pixels before.
 */
export async function sendTexture(renderer: WebGLRenderer, t: Texture): Promise<void> {
  const img = t.image as unknown;
  if (!img || renderer.properties.has(t)) return;
  if (t instanceof Data3DTexture && t.image.width * t.image.height * t.image.depth >= 4e6) return fillInSlices(renderer, t);
  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement && img.naturalWidth * img.naturalHeight >= 65536 && typeof createImageBitmap === 'function') {
    try {
      const src = img.currentSrc || img.src;
      const blob = src ? await fetch(src).then((res) => (res.ok ? res.blob() : null)).catch(() => null) : null;
      const bitmap = await createImageBitmap(blob ?? img, {
        imageOrientation: t.flipY ? 'flipY' : 'from-image',
        premultiplyAlpha: t.premultiplyAlpha ? 'premultiply' : 'none',
        colorSpaceConversion: 'none',
      });
      // Drawn meanwhile: it is on the card already.
      if (renderer.properties.has(t)) return bitmap.close();
      t.image = bitmap;
      t.flipY = false;
      t.needsUpdate = true;
    } catch {
      // Keep the <img>: it still uploads, only slower.
    }
  }
  const now = t.image as unknown;
  if (typeof ImageBitmap !== 'undefined' && now instanceof ImageBitmap && now.width * now.height >= STRIPS_FROM) {
    const from = new Texture(now);
    from.flipY = false;
    from.colorSpace = t.colorSpace;
    await fillInStrips(renderer, from, t);
    t.source.dataReady = true;
  } else renderer.initTexture(t);
}

/**
 * Copy `from`'s ImageBitmap into `to` (a texture of the same size without data yet), a strip a frame. All
 * callers share one queue: however many pictures arrive together, a frame carries one strip.
 */
export function fillInStrips(renderer: WebGLRenderer, from: Texture, to: Texture): Promise<void> {
  const job = queue.then(async () => {
    const { width, height } = from.image as ImageBitmap;
    await nextFrame();
    to.source.dataReady = false;
    renderer.initTexture(to); // room on the card, no pixels
    const mipmaps = to.generateMipmaps;
    to.generateMipmaps = false;
    const region = new Box2();
    const at = new Vector2();
    let last = 0;
    let ms = 0;
    for (let y = 0; y < height; ) {
      await nextFrame();
      const now = performance.now();
      if (last) fitStrip(ms, now - last);
      last = now;
      const end = Math.min(height, y + Math.max(16, Math.round(stripPx / width)));
      region.min.set(0, y);
      region.max.set(width, end);
      // The smaller copies are made once, from the whole picture.
      if (end === height) to.generateMipmaps = mipmaps;
      renderer.copyTextureToTexture(from, to, region, at.set(0, y));
      ms = performance.now() - now;
      y = end;
    }
    to.generateMipmaps = mipmaps;
  });
  queue = job.catch(() => undefined);
  return job;
}

/** A volume, a few slices a frame (a 256³ grid takes ~20 ms whole). */
function fillInSlices(renderer: WebGLRenderer, to: Data3DTexture): Promise<void> {
  const job = queue.then(async () => {
    const { width, height, depth } = to.image;
    const from = to.clone();
    from.source = new TextureSource({ ...to.image });
    from.needsUpdate = true;
    await nextFrame();
    to.source.dataReady = false;
    renderer.initTexture(to);
    const mipmaps = to.generateMipmaps;
    to.generateMipmaps = false;
    const slices = Math.max(1, Math.round(1.5e6 / (width * height)));
    for (let z = 0; z < depth; z += slices) {
      await nextFrame();
      const end = Math.min(depth, z + slices);
      if (end === depth) to.generateMipmaps = mipmaps;
      renderer.copyTextureToTexture(from, to, new Box3(new Vector3(0, 0, z), new Vector3(width, height, end)), new Vector3(0, 0, z));
    }
    to.generateMipmaps = mipmaps;
    to.source.dataReady = true;
  });
  queue = job.catch(() => undefined);
  return job;
}
