// Multi-threaded Barnes–Hut stepping for the Local Group bakes: the main thread builds the tree in
// shared memory, worker threads walk it for slices of the particles.
import { Worker } from 'node:worker_threads';
import { cpus } from 'node:os';
import { Tree, type ExternalAccel } from '../../src/localgroup/bake/nbody.ts';

export class ParallelNBody {
  private readonly tree: Tree;
  private readonly pos: Float64Array;
  private readonly acc: Float64Array;
  private readonly workers: Worker[];
  private ready: Promise<void>;
  private hasAcc = false;
  private readonly n: number;

  constructor(n: number, threads = Math.max(1, cpus().length - 1)) {
    this.n = n;
    this.tree = new Tree(4 * n + 16, n, true);
    const posBuf = new SharedArrayBuffer(3 * n * 8);
    const outBuf = new SharedArrayBuffer(3 * n * 8);
    this.pos = new Float64Array(posBuf);
    this.acc = new Float64Array(outBuf);
    this.workers = Array.from({ length: threads }, () => new Worker(new URL('./force-worker.ts', import.meta.url)));
    this.ready = Promise.all(this.workers.map((w) => this.call(w, { init: { tree: this.tree.buffers, pos: posBuf, out: outBuf } }))).then(() => {});
  }

  private call(w: Worker, msg: unknown): Promise<void> {
    return new Promise((res, rej) => {
      const onMsg = () => {
        w.off('error', onErr);
        res();
      };
      const onErr = (e: Error) => {
        w.off('message', onMsg);
        rej(e);
      };
      w.once('message', onMsg);
      w.once('error', onErr);
      w.postMessage(msg);
    });
  }

  /** Accelerations for state [x y z vx vy vz] × n into this.acc. */
  async forces(state: Float64Array, masses: Float64Array, theta: number, eps: number, ext?: ExternalAccel): Promise<Float64Array> {
    await this.ready;
    const n = this.n;
    for (let i = 0; i < n; i++) {
      this.pos[3 * i] = state[6 * i];
      this.pos[3 * i + 1] = state[6 * i + 1];
      this.pos[3 * i + 2] = state[6 * i + 2];
    }
    if (!this.tree.build(this.pos, masses, n)) this.acc.fill(0);
    else {
      const k = this.workers.length;
      await Promise.all(this.workers.map((w, j) => this.call(w, { from: Math.floor((j * n) / k), to: Math.floor(((j + 1) * n) / k), theta, eps })));
    }
    ext?.(this.pos, n, this.acc);
    return this.acc;
  }

  /** One kick-drift-kick step in place. */
  async step(state: Float64Array, masses: Float64Array, dt: number, theta: number, eps: number, ext?: ExternalAccel): Promise<void> {
    const n = this.n;
    if (!this.hasAcc) await this.forces(state, masses, theta, eps, ext);
    this.hasAcc = true;
    const a = this.acc;
    for (let i = 0; i < n; i++) {
      for (let d = 0; d < 3; d++) state[6 * i + 3 + d] += 0.5 * dt * a[3 * i + d];
      for (let d = 0; d < 3; d++) state[6 * i + d] += dt * state[6 * i + 3 + d];
    }
    await this.forces(state, masses, theta, eps, ext);
    for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) state[6 * i + 3 + d] += 0.5 * dt * a[3 * i + d];
  }

  dispose(): Promise<number[]> {
    return Promise.all(this.workers.map((w) => w.terminate()));
  }
}
