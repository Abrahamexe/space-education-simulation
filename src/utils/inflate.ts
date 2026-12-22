let worker: Worker | null = null;
let nextId = 0;
const jobs = new Map<number, { ok: (d: Uint8Array<ArrayBuffer>) => void; fail: (e: Error) => void }>();

/**
 * Unpack zlib data in a worker. Called from the page, DecompressionStream does its work in chunks of
 * ~12 ms on the main thread: up to 90 ms in one frame for the 256³ grids. The packed buffer is handed over.
 */
export async function inflate(packed: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof Worker === 'undefined') {
    const out = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(out).arrayBuffer());
  }
  if (!worker) {
    worker = new Worker(new URL('./inflate.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; data: ArrayBuffer; error?: string }>) => {
      const job = jobs.get(e.data.id);
      jobs.delete(e.data.id);
      if (e.data.error) job?.fail(new Error(e.data.error));
      else job?.ok(new Uint8Array(e.data.data));
    };
    worker.onerror = () => {
      for (const job of jobs.values()) job.fail(new Error('inflate worker'));
      jobs.clear();
      worker = null;
    };
  }
  const id = nextId++;
  const w = worker;
  return new Promise((ok, fail) => {
    jobs.set(id, { ok, fail });
    w.postMessage({ id, packed }, [packed]);
  });
}
