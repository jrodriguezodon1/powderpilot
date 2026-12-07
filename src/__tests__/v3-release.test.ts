import { describe, expect, it } from 'bun:test';
import { haversineKm } from '@/data/resorts';
import { getTrailCatalog, normalizeDifficulty, TRAIL_SOURCE } from '@/data/trails';
import { locationErrorMessage, shouldAutoReadLocation } from '@/location/locationState';
import { getInstallEnvironment } from '@/pwa/install';


describe('trail catalog', () => {
  it('ships local named runs and lifts for all nine planner mountains', () => {
    expect(TRAIL_SOURCE.buildTimestamp).toBe('2026-12-07T01:03:23.426Z');
    expect(TRAIL_SOURCE.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(TRAIL_SOURCE.generatedAt).not.toBe(TRAIL_SOURCE.buildTimestamp);
    const slugs = [
      'arapahoe-basin-co', 'copper-mountain-co', 'eldora-co', 'steamboat-co',
      'winter-park-co', 'aspen-mountain-co', 'aspen-highlands-co', 'buttermilk-co', 'snowmass-co',
    ];
    for (const slug of slugs) {
      const catalog = getTrailCatalog(slug);
      expect(catalog).toBeDefined();
      expect(catalog!.runs.features.some((f) => Boolean(f.properties.name))).toBe(true);
      expect(catalog!.lifts.features.some((f) => Boolean(f.properties.name))).toBe(true);
      expect(catalog!.source.buildTimestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
  });

  it('normalizes US difficulty without inventing operational status', () => {
    expect(normalizeDifficulty('easy')).toBe('green');
    expect(normalizeDifficulty('intermediate')).toBe('blue');
    expect(normalizeDifficulty('advanced')).toBe('black');
    expect(normalizeDifficulty('expert')).toBe('double-black');
    const feature = getTrailCatalog('arapahoe-basin-co')!.runs.features[0]!;
    expect(feature.properties).not.toHaveProperty('open');
    expect(feature.properties).not.toHaveProperty('status');
  });
});

describe('location privacy and distance', () => {
  it('only auto-reads an already-granted permission', () => {
    expect(shouldAutoReadLocation('granted')).toBe(true);
    expect(shouldAutoReadLocation('prompt')).toBe(false);
    expect(shouldAutoReadLocation('denied')).toBe(false);
  });

  it('provides useful denial and timeout feedback', () => {
    expect(locationErrorMessage(1)).toMatch(/denied/i);
    expect(locationErrorMessage(3)).toMatch(/timed out/i);
  });

  it('computes straight-line distance', () => {
    expect(Math.round(haversineKm(39.7392, -104.9903, 39.8868, -105.7625))).toBe(68);
  });
});

describe('install environment', () => {
  it('hides install affordance in standalone mode', () => {
    expect(getInstallEnvironment({ standalone: true, ios: false, promptReady: true })).toBe('hidden');
  });
  it('uses iOS instructions where beforeinstallprompt is unavailable', () => {
    expect(getInstallEnvironment({ standalone: false, ios: true, promptReady: false })).toBe('ios-instructions');
  });
  it('offers an explicit install button only when prompt is ready', () => {
    expect(getInstallEnvironment({ standalone: false, ios: false, promptReady: true })).toBe('prompt');
    expect(getInstallEnvironment({ standalone: false, ios: false, promptReady: false })).toBe('unavailable');
  });
});
