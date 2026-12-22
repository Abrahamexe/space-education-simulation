export interface Picture {
  /** Upside down in memory, as WebGL wants it. */
  bitmap: ImageBitmap;
  /** The picture at sample×sample (sRGB, rows top-down), if asked for. */
  px: Uint8ClampedArray | null;
}

interface Job {
  id: number;
  url: string;
  sample: number;
  ok: (p: Picture) => void;
  fail: (e: Error) => void;
}

/** Two at a time: decoding on every core at once starves the frames. */
const WORKERS = 2;
const queue: Job[] = [];
const idle: Worker[] = [];
let made = 0;
let nextId = 0;

/** Pictures can be decoded in a worker here. */
export const PICTURE_WORKERS = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function';

function pump(): void {
  while (queue.length) {
    let w = idle.pop();
    if (!w) {
      if (made >= WORKERS) return;
      made++;
      w = new Worker(new URL('./picture.worker.ts', import.meta.url), { type: 'module' });
    }
    const worker = w;
    const job = queue.shift()!;
    const next = () => {
      idle.push(worker);
      pump();
    };
    worker.onmessage = (e: MessageEvent<{ bitmap: ImageBitmap; px: Uint8ClampedArray | null; error?: string }>) => {
      if (e.data.error) job.fail(new Error(e.data.error));
      else job.ok(e.data);
      next();
    };
    worker.onerror = () => {
      job.fail(new Error(`worker: ${job.url}`));
      next();
    };
    worker.postMessage({ id: job.id, url: job.url, sample: job.sample });
  }
}

/**
 * Fetch and decode a picture without touching the main thread: even createImageBitmap() called from the
 * page hands its result over in a task there (25–40 ms for an 8K map).
 */
export function decodePicture(url: string, sample = 0): Promise<Picture> {
  return new Promise((ok, fail) => {
    queue.push({ id: nextId++, url: new URL(url, location.href).href, sample, ok, fail });
    pump();
  });
}
