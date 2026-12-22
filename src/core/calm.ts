let moving: () => boolean = () => false;

/** Set once by the app: is the camera on a flight (of any view)? */
export function setMotion(fn: () => boolean): void {
  moving = fn;
}

/** Is the camera on a flight now? */
export const flying = (): boolean => moving();

/**
 * Background work waits here while the camera flies: compiling and uploading for another view is what
 * makes a flight stutter. `hurry`: someone needs the result now.
 */
export async function calm(hurry: () => boolean = () => false): Promise<void> {
  while (moving() && !hurry()) await new Promise((ok) => setTimeout(ok, 80));
}
