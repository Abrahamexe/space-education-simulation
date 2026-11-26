/// <reference lib="webworker" />
import { sprayStream, type SprayOptions } from './physics/stream.ts';
import { runEnsemble, type EnsembleInput } from './physics/ensemble.ts';

export type LgRequest = { id: number; kind: 'stream'; input: SprayOptions } | { id: number; kind: 'ensemble'; input: EnsembleInput };

self.onmessage = (e: MessageEvent<LgRequest>) => {
  const m = e.data;
  if (m.kind === 'stream') {
    const out = sprayStream(m.input);
    self.postMessage({ id: m.id, output: out }, [out.stars.buffer, out.prog.buffer]);
  } else {
    const out = runEnsemble(m.input);
    self.postMessage({ id: m.id, output: out }, [out.tracks.buffer, out.merged.buffer, out.tMerge.buffer]);
  }
};
