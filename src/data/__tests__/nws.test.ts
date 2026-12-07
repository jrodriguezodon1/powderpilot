import { describe, expect, it } from 'bun:test';
import { parseNwsSnowfallValues } from '@/data/nws';

describe('parseNwsSnowfallValues', () => {
  it('preserves interval boundaries, including intervals that cross midnight', () => {
    expect(parseNwsSnowfallValues([
      { validTime: '2026-12-06T21:00:00+00:00/PT6H', value: 0.05 },
    ], 'wmoUnit:m')).toEqual([
      {
        startTime: '2026-12-06T21:00:00.000Z',
        endTime: '2026-12-07T03:00:00.000Z',
        snowfallCm: 5,
      },
    ]);
  });

  it('preserves explicit zero guidance instead of dropping it', () => {
    expect(parseNwsSnowfallValues([
      { validTime: '2026-12-06T12:00:00Z/PT6H', value: 0 },
    ], 'wmoUnit:m')).toEqual([
      {
        startTime: '2026-12-06T12:00:00.000Z',
        endTime: '2026-12-06T18:00:00.000Z',
        snowfallCm: 0,
      },
    ]);
  });

  it('retains the NWS source update time when available', () => {
    expect(parseNwsSnowfallValues([
      { validTime: '2026-12-06T12:00:00Z/PT6H', value: 0.02 },
    ], 'wmoUnit:m', '2026-12-06T10:45:00Z')[0]?.sourceUpdatedAt).toBe(
      '2026-12-06T10:45:00.000Z',
    );
  });

  it('ignores null values and malformed intervals', () => {
    expect(parseNwsSnowfallValues([
      { validTime: 'not-an-interval', value: 0.1 },
      { validTime: '2026-12-06T12:00:00Z/PT6H', value: null },
    ], 'wmoUnit:m')).toEqual([]);
  });
});
