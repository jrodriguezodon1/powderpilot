export const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export function resolveMapStyleUrl(value: string | undefined): string {
  if (!value) return DEFAULT_MAP_STYLE_URL;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.href : DEFAULT_MAP_STYLE_URL;
  } catch {
    return DEFAULT_MAP_STYLE_URL;
  }
}

export const MAP_STYLE_URL = resolveMapStyleUrl(import.meta.env.VITE_MAP_STYLE_URL);
