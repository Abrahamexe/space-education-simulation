/**
 * How large things are drawn beyond the Solar System (whose own switch is ScaleTransition).
 * `cinematic`: pictures as staged, small galaxies and planets enlarged so that they can be seen.
 * `real`: pictures at the size measured on the sky, nothing enlarged.
 */
export type SizeMode = 'cinematic' | 'real';

let mode: SizeMode = 'cinematic';
const fns = new Set<() => void>();

export const sizeMode = {
  get mode(): SizeMode {
    return mode;
  },
  get real(): boolean {
    return mode === 'real';
  },
  set(m: SizeMode): void {
    if (m === mode) return;
    mode = m;
    fns.forEach((fn) => fn());
  },
  onChange(fn: () => void): void {
    fns.add(fn);
  },
};
