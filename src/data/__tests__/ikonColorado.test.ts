import { describe, expect, it } from 'bun:test';
import { COLORADO_IKON_RESORTS } from '@/data/resorts';

const expected = ['Arapahoe Basin', 'Copper Mountain', 'Eldora', 'Steamboat', 'Winter Park', 'Aspen Mountain (Ajax)', 'Aspen Highlands', 'Buttermilk', 'Snowmass'];

describe('Colorado Ikon planner catalog', () => {
  it('contains exactly the nine physical mountains', () => {
    expect(COLORADO_IKON_RESORTS.map((r) => r.name)).toEqual(expected);
    expect(new Set(COLORADO_IKON_RESORTS.map((r) => r.slug)).size).toBe(9);
  });
  it('has complete decision links and Ikon metadata', () => {
    for (const resort of COLORADO_IKON_RESORTS) {
      expect(resort.ikon?.included).toBe(true);
      expect(resort.website).toMatch(/^https:\/\//);
      expect(resort.snowReportUrl).toMatch(/^https:\/\//);
      expect(resort.camsUrl).toMatch(/^https:\/\//);
    }
  });
  it('does not include Epic mountains', () => {
    expect(COLORADO_IKON_RESORTS.some((r) => ['vail-co', 'breckenridge-co'].includes(r.slug))).toBe(false);
  });
});
