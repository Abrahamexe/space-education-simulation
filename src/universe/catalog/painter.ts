import type { GalaxyPaint } from './paint.ts';

/** Side of a painted picture (px). */
const SIZE = 1536;

let worker: Worker | null = null;
let nextId = 0;
const jobs = new Map<number, { ok: (url: string) => void; fail: (e: Error) => void }>();

async function onPage(p: GalaxyPaint): Promise<string> {
  const { paintGalaxy } = await import('./paint.ts');
  const n = 768;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  canvas.getContext('2d')!.putImageData(new ImageData(paintGalaxy(p, n) as Uint8ClampedArray<ArrayBuffer>, n, n), 0, 0);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : fail(new Error('paint'))), 'image/jpeg', 0.94));
}

/** Paints a galaxy (about two seconds, in a worker) and gives the picture's address. */
export function paint(p: GalaxyPaint): Promise<string> {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return onPage(p);
  if (!worker) {
    worker = new Worker(new URL('./paint.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; blob: Blob; error?: string }>) => {
      const job = jobs.get(e.data.id);
      jobs.delete(e.data.id);
      if (e.data.error) job?.fail(new Error(e.data.error));
      else job?.ok(URL.createObjectURL(e.data.blob));
    };
    worker.onerror = () => {
      for (const job of jobs.values()) job.fail(new Error('paint worker'));
      jobs.clear();
      worker = null;
    };
  }
  const id = nextId++;
  const w = worker;
  return new Promise((ok, fail) => {
    jobs.set(id, { ok, fail });
    w.postMessage({ id, paint: p, size: SIZE });
  });
}
