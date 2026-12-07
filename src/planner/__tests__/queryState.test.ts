import { describe, expect, it } from 'bun:test';
import { clampPlannerQuery, normalizePlannerQuery, parsePlannerQuery, updatePlannerQuery } from '@/planner/queryState';

describe('planner query state', () => {
  it('validates mountain, date and layer', () => {
    expect(parsePlannerQuery('?mountain=eldora-co&date=2026-12-12&layer=snow')).toEqual({ mountain: 'eldora-co', date: '2026-12-12', layer: 'snow' });
    expect(parsePlannerQuery('?mountain=vail-co&date=nope&layer=heat')).toEqual({});
  });
  it('preserves unrelated params when updating planner state', () => {
    expect(updatePlannerQuery('?utm=x', { mountain: 'snowmass-co', layer: 'risk' })).toContain('utm=x');
  });
  it('clamps invalid and out-of-range dates to the available outlook', () => {
    const dates = ['2026-12-07', '2026-12-08', '2026-12-09'];
    expect(clampPlannerQuery('?date=2026-12-01&mountain=nope', dates)).toEqual({ date: '2026-12-07' });
    expect(clampPlannerQuery('?date=2026-12-08&layer=risk', dates)).toEqual({ date: '2026-12-08', layer: 'risk' });
  });
  it('removes invalid controlled values while preserving unrelated params', () => {
    expect(normalizePlannerQuery('?date=old&mountain=nope&layer=heat&utm=x', { date: '2026-12-07' })).toBe('?utm=x&date=2026-12-07');
  });
});
