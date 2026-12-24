import {
  LinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  type ColorSpace,
  type WebGLRenderer,
} from 'three';
import { paintedUrl } from './painted';
import { decodePicture, PICTURE_WORKERS } from './pictures';
import { fillInStrips, STRIPS_FROM } from './uploads';

export interface TextureOptions {
  colorSpace?: ColorSpace;
  /** Disable mipmaps (e.g. equirect skies where the u-seam breaks them). */
  mipmaps?: boolean;
  wrapRepeatS?: boolean;
}

type ProgressFn = (ratio: number) => void;

function readPixels(image: CanvasImageSource, n: number): Uint8ClampedArray | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(image, 0, 0, n, n);
  return g.getImageData(0, 0, n, n).data;
}

/**
 * Texture loading with progress reporting.
 *
 * `load` counts towards the blocking progress bar shown at start-up;
 * `loadDeferred` runs after the critical set and is not counted, used to
 * swap low-resolution textures for high-resolution ones in the background.
 */
export class Loader {
  private readonly loader = new TextureLoader();
  private readonly maxAnisotropy: number;
  private total = 0;
  private done = 0;
  private readonly pending: Promise<unknown>[] = [];
  private readonly progressFns = new Set<ProgressFn>();

  constructor(readonly renderer: WebGLRenderer) {
    this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  }

  private async url(path: string): Promise<string> {
    return (await paintedUrl(path)) ?? `${import.meta.env.BASE_URL}${path}`;
  }

  private configure(tex: Texture, opts: TextureOptions): Texture {
    tex.colorSpace = opts.colorSpace ?? SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    if (opts.mipmaps === false) {
      tex.generateMipmaps = false;
      tex.minFilter = LinearFilter;
    }
    if (opts.wrapRepeatS) tex.wrapS = RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Load and decode off the main thread. Otherwise the JPEG is decoded inside
   * the first texture upload, on the frame that first shows it (the 4K
   * galaxy disc stalled the galaxy entry for ~0.6 s that way).
   *
   * 4K pictures become ImageBitmaps decoded from the file's bytes: in Chrome
   * `img.decode()` does not take the work off the upload (a 4K JPEG still cost
   * ~300 ms on the main thread), a Blob-decoded bitmap uploads in ~50 ms. They
   * are flipped while decoding (WebGL ignores flipY for bitmaps), so they are
   * only for pictures nobody reads pixels from (the 1K/2K ones that seed
   * particles stay <img>).
   */
  private async fetch(path: string): Promise<Texture> {
    if (/(^|[_/])[48]k[_.]/i.test(path) && typeof createImageBitmap === 'function') {
      try {
        const res = await fetch(await this.url(path));
        if (!res.ok) throw new Error(`${res.status} ${path}`);
        const bitmap = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const tex = new Texture(bitmap);
        tex.flipY = false;
        return tex;
      } catch {
        /* fall back to the <img> path below */
      }
    }
    const tex = await this.loader.loadAsync(await this.url(path));
    const img = tex.image as HTMLImageElement | undefined;
    try {
      await img?.decode?.();
    } catch {
      /* undecodable here: the upload decodes it as before */
    }
    return tex;
  }

  private emit(): void {
    const ratio = this.total === 0 ? 1 : this.done / this.total;
    this.progressFns.forEach((fn) => fn(ratio));
  }

  /** Critical texture: counted in start-up progress. */
  load(path: string, opts: TextureOptions = {}): Promise<Texture> {
    this.total++;
    this.emit();
    const p = this.fetch(path).then(
      (tex) => {
        this.done++;
        this.emit();
        return this.configure(tex, opts);
      },
      (err: unknown) => {
        this.done++;
        this.emit();
        throw err;
      },
    );
    this.pending.push(p.catch(() => undefined));
    return p;
  }

  /** Background loads start once this is over (the opening shot). */
  quiet: Promise<void> = Promise.resolve();

  /** Non-critical texture, loaded in the background. */
  loadDeferred(path: string, opts: TextureOptions = {}): Promise<Texture> {
    return this.loadSampled(path, 0, opts).then((r) => r.tex);
  }

  /** The same, with the picture's pixels at n×n (sRGB, rows top-down) for whoever builds from them. */
  async loadSampled(path: string, n: number, opts: TextureOptions = {}): Promise<{ tex: Texture; px: Uint8ClampedArray | null }> {
    await this.quiet;
    let tex: Texture;
    let px: Uint8ClampedArray | null = null;
    if (PICTURE_WORKERS) {
      const p = await decodePicture(await this.url(path), n);
      tex = new Texture(p.bitmap);
      tex.flipY = false;
      px = p.px;
    } else {
      tex = await this.fetch(path);
      if (n) px = readPixels(tex.image as CanvasImageSource, n);
    }
    return { tex: await this.inStrips(this.configure(tex, opts), opts), px };
  }

  /** A 4K picture takes ~100 ms to hand to the graphics card: it goes over in strips and is given out whole. */
  private async inStrips(tex: Texture, opts: TextureOptions): Promise<Texture> {
    const bitmap = tex.image as unknown;
    if (typeof ImageBitmap === 'undefined' || !(bitmap instanceof ImageBitmap) || bitmap.width * bitmap.height < STRIPS_FROM) return tex;
    const { width, height } = bitmap;
    const out = this.configure(new Texture({ width, height } as unknown as HTMLImageElement), opts);
    out.flipY = false;
    await fillInStrips(this.renderer, tex, out);
    bitmap.close();
    tex.dispose();
    return out;
  }

  onProgress(fn: ProgressFn): () => void {
    this.progressFns.add(fn);
    fn(this.total === 0 ? 0 : this.done / this.total);
    return () => this.progressFns.delete(fn);
  }

  /** Resolves when every critical texture requested so far has settled. */
  async whenIdle(): Promise<void> {
    let seen = -1;
    while (seen !== this.pending.length) {
      seen = this.pending.length;
      await Promise.all(this.pending);
    }
  }
}
