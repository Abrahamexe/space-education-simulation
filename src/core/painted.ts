/** Pictures made here and not fetched (universe/catalog/painter.ts): name → its address once it is painted. */
const made = new Map<string, Promise<string>>();

export function addPainted(name: string, url: Promise<string>): void {
  made.set(name, url);
}

export function dropPainted(name: string): void {
  void made.get(name)?.then((u) => URL.revokeObjectURL(u), () => undefined);
  made.delete(name);
}

/** The address of `…/painted/<name>_1k.jpg` or `_4k.jpg` (one picture for both); undefined: an ordinary file. */
export function paintedUrl(path: string): Promise<string> | undefined {
  const m = /\/painted\/(.+)_[14]k\.jpg$/.exec(path);
  return m ? (made.get(m[1]) ?? Promise.reject(new Error(path))) : undefined;
}
