import {
  Box2,
  LinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  type ColorSpace,
  type WebGLRenderer,
} from 'three';

export interface TextureOptions {
  colorSpace?: ColorSpace;
  /** Disable mipmaps (e.g. equirect skies where the u-seam breaks them). */
  mipmaps?: boolean;
  wrapRepeatS?: boolean;
}

type ProgressFn = (ratio: number) => void;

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

  private url(path: string): string {
    return `${import.meta.env.BASE_URL}${path}`;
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
        const res = await fetch(this.url(path));
        if (!res.ok) throw new Error(`${res.status} ${path}`);
        const bitmap = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const tex = new Texture(bitmap);
        tex.flipY = false;
        return tex;
      } catch {
        /* fall back to the <img> path below */
      }
    }
    const tex = await this.loader.loadAsync(this.url(path));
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

  /** Non-critical texture, loaded in the background. */
  loadDeferred(path: string, opts: TextureOptions = {}): Promise<Texture> {
    return this.fetch(path).then((tex) => this.inStrips(this.configure(tex, opts), opts));
  }

  /**
   * A 4K picture takes ~100 ms to hand to the graphics card, a visible hitch in a flight: it goes over in
   * strips, one per frame, and is given out once it is whole.
   */
  private async inStrips(tex: Texture, opts: TextureOptions): Promise<Texture> {
    const bitmap = tex.image as unknown;
    if (typeof ImageBitmap === 'undefined' || !(bitmap instanceof ImageBitmap) || bitmap.width * bitmap.height < 4e6) return tex;
    const { width, height } = bitmap;
    const out = this.configure(new Texture({ width, height } as unknown as HTMLImageElement), opts);
    out.flipY = false;
    out.source.dataReady = false;
    this.renderer.initTexture(out);
    const mipmaps = out.generateMipmaps;
    out.generateMipmaps = false;
    const rows = Math.max(64, Math.ceil(1.6e6 / width));
    const region = new Box2();
    const at = new Vector2();
    for (let y = 0; y < height; y += rows) {
      await new Promise((ok) => setTimeout(ok, 16));
      const end = Math.min(height, y + rows);
      region.min.set(0, y);
      region.max.set(width, end);
      // The smaller copies are made once, from the whole picture.
      if (end === height) out.generateMipmaps = mipmaps;
      this.renderer.copyTextureToTexture(tex, out, region, at.set(0, y));
    }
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
