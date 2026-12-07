import { describe, expect, it } from 'bun:test';
import { resolveSourceUrl, resolveNwsUserAgent } from '@/config/source';

describe('source configuration', () => {
  it('only resolves a configured HTTP source URL', () => {
    expect(resolveSourceUrl(undefined)).toBeNull();
    expect(resolveSourceUrl('')).toBeNull();
    expect(resolveSourceUrl('javascript:alert(1)')).toBeNull();
    expect(resolveSourceUrl(' https://example.com/powderpilot ')).toBe('https://example.com/powderpilot');
  });

  it('uses a neutral NWS product identifier with configured source contact', () => {
    expect(resolveNwsUserAgent('https://example.com/powderpilot')).toBe(
      'ColoradoSnowForecastClient/1.0 (https://example.com/powderpilot)',
    );
  });

  it('uses an explicitly labeled development/upstream fallback', () => {
    expect(resolveNwsUserAgent(undefined)).toBe(
      'ColoradoSnowForecastClient/1.0 (development fork; upstream https://github.com/Ofekw/pow.fyi)',
    );
  });
});