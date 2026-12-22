// Fetches and decodes pictures off the main thread (pictures.ts).
self.onmessage = async (e: MessageEvent<{ id: number; url: string; sample: number }>) => {
  const { id, url, sample } = e.data;
  const post = (self as unknown as Worker).postMessage.bind(self) as Worker['postMessage'];
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    let px: Uint8ClampedArray | null = null;
    if (sample) {
      const upright = await createImageBitmap(blob);
      const g = new OffscreenCanvas(sample, sample).getContext('2d', { willReadFrequently: true })!;
      g.drawImage(upright, 0, 0, sample, sample);
      upright.close();
      px = g.getImageData(0, 0, sample, sample).data;
    }
    post({ id, bitmap, px }, px ? [bitmap, px.buffer] : [bitmap]);
  } catch (err) {
    post({ id, error: String(err) });
  }
};
