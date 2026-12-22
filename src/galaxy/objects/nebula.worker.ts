import { computeNebula, type NebulaBuildInput } from './nebulaBuild';

// Builds SlicedNebula depth maps and particles off the main thread.
self.onmessage = (e: MessageEvent<{ id: number; input: NebulaBuildInput }>) => {
  const out = computeNebula(e.data.input);
  const buffers = [out.depth.buffer, out.cover.buffer, out.pos.buffer, out.col.buffer, out.size.buffer];
  if (out.surround) buffers.push(out.surround.tint.buffer, out.surround.pos.buffer, out.surround.col.buffer, out.surround.size.buffer);
  (self as unknown as Worker).postMessage({ id: e.data.id, out }, buffers as Transferable[]);
};
