import { describe, expect, it } from 'bun:test';
import { DEFAULT_MAP_STYLE_URL, resolveMapStyleUrl } from '@/config/map';

describe('map style config', () => {
  it('defaults to OpenFreeMap Liberty', () => expect(DEFAULT_MAP_STYLE_URL).toContain('openfreemap.org/styles/liberty'));
  it('accepts only absolute HTTPS style urls', () => {
    expect(resolveMapStyleUrl('https://maps.example.com/style.json')).toBe('https://maps.example.com/style.json');
    expect(resolveMapStyleUrl('http://maps.example.com/style.json')).toBe(DEFAULT_MAP_STYLE_URL);
    expect(resolveMapStyleUrl('javascript:alert(1)')).toBe(DEFAULT_MAP_STYLE_URL);
    expect(resolveMapStyleUrl('/local-style.json')).toBe(DEFAULT_MAP_STYLE_URL);
  });
});
