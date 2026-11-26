export { lang, locale, setLanguage, tx, tj, type Lang } from './core';
import { tr } from './tr';

/** Shared UI strings (Turkish source; translated through t() as they are built). */
export function strings(): typeof tr {
  return tr;
}
