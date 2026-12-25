let now: { close(): void } | null = null;

/** One full page at a time: the one before is closed first, so that each finds clock and camera as they were. */
export function alone(page: { close(): void }): void {
  if (now && now !== page) now.close();
  now = page;
}

/** On a phone the sources of such a page take two lines; a touch opens them, another closes them. */
document.addEventListener('click', (e) => (e.target as Element).closest?.('.sunlife footer p[data-src]')?.toggleAttribute('data-open'));
