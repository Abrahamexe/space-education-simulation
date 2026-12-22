// Unpacks zlib data off the main thread (inflate.ts).
self.onmessage = async (e: MessageEvent<{ id: number; packed: ArrayBuffer }>) => {
  const { id, packed } = e.data;
  const post = (self as unknown as Worker).postMessage.bind(self) as Worker['postMessage'];
  try {
    const out = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
    const data = await new Response(out).arrayBuffer();
    post({ id, data }, [data]);
  } catch (err) {
    post({ id, error: String(err) });
  }
};
