export const UPSTREAM_SOURCE_URL = 'https://github.com/Ofekw/pow.fyi';

export function resolveSourceUrl(value: string | undefined): string | null {
  const candidate = value?.trim();
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' || url.protocol === 'http:' ? candidate : null;
  } catch {
    return null;
  }
}

export function getConfiguredSourceUrl(): string | null {
  const env = (import.meta as ImportMeta & { env?: { VITE_SOURCE_URL?: string } }).env;
  return resolveSourceUrl(env?.VITE_SOURCE_URL);
}

export function resolveNwsUserAgent(sourceUrl: string | undefined): string {
  const configured = resolveSourceUrl(sourceUrl);
  return configured
    ? `ColoradoSnowForecastClient/1.0 (${configured})`
    : `ColoradoSnowForecastClient/1.0 (development fork; upstream ${UPSTREAM_SOURCE_URL})`;
}