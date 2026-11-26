/**
 * Latest-wins request queue: while a slider is dragged only the newest request matters. A new
 * request resolves every pending one with null, and answers for superseded ids are dropped.
 */
export function createLatest<I, O>(post: (id: number, inp: I) => void): {
  request(inp: I): Promise<O | null>;
  resolve(id: number, out: O): void;
} {
  let next = 0;
  const pending = new Map<number, (o: O | null) => void>();
  return {
    request(inp) {
      for (const done of pending.values()) done(null);
      pending.clear();
      const id = ++next;
      const p = new Promise<O | null>((res) => pending.set(id, res));
      post(id, inp);
      return p;
    },
    resolve(id, out) {
      const done = pending.get(id);
      if (!done) return;
      pending.delete(id);
      done(out);
    },
  };
}
