const base: string = import.meta.env?.BASE_URL ?? '/';

/** Public files live next to the page, which may be hosted under a subfolder. */
export function assetUrl(path: string): string {
  return `${base.replace(/\/$/, '')}${path}`;
}
