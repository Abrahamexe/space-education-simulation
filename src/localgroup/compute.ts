import { createLatest } from './latest.ts';
import type { SprayOptions } from './physics/stream.ts';
import type { EnsembleInput, EnsembleResult } from './physics/ensemble.ts';
import type { LgRequest } from './lg.worker.ts';
import { workerOptions } from '../i18n/core.ts';

type StreamOut = { stars: Float32Array; prog: Float32Array };

/**
 * Live Local Group calculations off the main thread: one worker, and per kind only the newest
 * request is answered (slider drags never queue up).
 */
export class LgCompute {
  private readonly worker = new Worker(new URL('./lg.worker.ts', import.meta.url), /* @vite-ignore */ workerOptions());
  private readonly streamQ = createLatest<SprayOptions, StreamOut>((id, input) => this.post({ id, kind: 'stream', input }));
  private readonly ensembleQ = createLatest<EnsembleInput, EnsembleResult>((id, input) => this.post({ id, kind: 'ensemble', input }));
  private readonly kinds = new Map<number, 'stream' | 'ensemble'>();
  private uid = 0;
  private readonly ids = new Map<number, number>();
  /** Per kind: a request is running in the worker; the newest one waiting behind it. */
  private readonly busy = new Set<'stream' | 'ensemble'>();
  private readonly waiting = new Map<'stream' | 'ensemble', LgRequest>();

  constructor() {
    this.worker.onmessage = (e: MessageEvent<{ id: number; output: StreamOut | EnsembleResult }>) => {
      const kind = this.kinds.get(e.data.id);
      const local = this.ids.get(e.data.id);
      this.kinds.delete(e.data.id);
      if (kind) {
        this.busy.delete(kind);
        const next = this.waiting.get(kind);
        if (next) {
          this.waiting.delete(kind);
          this.send(next);
        }
      }
      this.ids.delete(e.data.id);
      if (kind === 'stream') this.streamQ.resolve(local!, e.data.output as StreamOut);
      else if (kind === 'ensemble') this.ensembleQ.resolve(local!, e.data.output as EnsembleResult);
    };
  }

  private post(req: LgRequest): void {
    if (this.busy.has(req.kind)) this.waiting.set(req.kind, req);
    else this.send(req);
  }

  private send(req: LgRequest): void {
    this.busy.add(req.kind);
    const wid = ++this.uid;
    this.kinds.set(wid, req.kind);
    this.ids.set(wid, req.id);
    this.worker.postMessage({ ...req, id: wid });
  }

  stream(input: SprayOptions): Promise<StreamOut | null> {
    return this.streamQ.request(input);
  }

  ensemble(input: EnsembleInput): Promise<EnsembleResult | null> {
    return this.ensembleQ.request(input);
  }

  dispose(): void {
    this.worker.terminate();
  }
}
