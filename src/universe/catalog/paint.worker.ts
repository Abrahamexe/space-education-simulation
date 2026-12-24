// Paints a galaxy off the main thread (painter.ts).
import { paintGalaxy, type GalaxyPaint } from './paint.ts';

self.onmessage = async (e: MessageEvent<{ id: number; paint: GalaxyPaint; size: number }>) => {
  const { id, paint, size } = e.data;
  const post = (self as unknown as Worker).postMessage.bind(self) as Worker['postMessage'];
  try {
    const canvas = new OffscreenCanvas(size, size);
    const g = canvas.getContext('2d')!;
    g.putImageData(new ImageData(paintGalaxy(paint, size) as Uint8ClampedArray<ArrayBuffer>, size, size), 0, 0);
    post({ id, blob: await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.94 }) });
  } catch (err) {
    post({ id, error: String(err) });
  }
};
