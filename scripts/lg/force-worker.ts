// Walks a shared Barnes–Hut tree for a slice of particles (see scripts/lg/parallel.ts).
import { parentPort } from 'node:worker_threads';
import { Tree, type TreeBuffers } from '../../src/localgroup/bake/nbody.ts';

let tree: Tree | null = null;
let pos: Float64Array | null = null;
let out: Float64Array | null = null;

parentPort!.on('message', (m: { init?: { tree: TreeBuffers; pos: SharedArrayBuffer; out: SharedArrayBuffer }; from?: number; to?: number; theta?: number; eps?: number }) => {
  if (m.init) {
    tree = new Tree(m.init.tree.cap, m.init.tree.nOrder, true, m.init.tree);
    pos = new Float64Array(m.init.pos);
    out = new Float64Array(m.init.out);
    parentPort!.postMessage('ready');
    return;
  }
  tree!.walk(pos!, m.from!, m.to!, m.theta!, m.eps!, out!);
  parentPort!.postMessage('done');
});
