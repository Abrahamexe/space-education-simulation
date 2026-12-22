import { buildWebField } from './webField';

self.onmessage = (e: MessageEvent<{ seed: number; amp: number; om: number }>) => {
  const f = buildWebField(e.data.seed, e.data.amp, e.data.om);
  (self as unknown as Worker).postMessage(f, [f.dm.buffer, f.gas.buffer, f.galQ.buffer, f.galPsi.buffer, f.galForm.buffer, f.galLum.buffer] as Transferable[]);
};
