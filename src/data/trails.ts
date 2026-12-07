import rawCatalog from './generated/trails.json';

export type TrailDifficulty = 'green' | 'blue' | 'black' | 'double-black' | 'unknown';
export interface TrailProperties {
  id: string;
  name: string | null;
  difficulty?: string;
  grooming?: string | null;
  snowmaking?: boolean | null;
  gladed?: boolean | null;
  liftType?: string;
  capacity?: number | null;
  detachable?: boolean | null;
  heated?: boolean | null;
}
export type TrailGeometry = { type: 'LineString'; coordinates: number[][] } | { type: 'MultiLineString'; coordinates: number[][][] };
export interface TrailFeature { type: 'Feature'; geometry: TrailGeometry; properties: TrailProperties }
export interface TrailCollection { type: 'FeatureCollection'; features: TrailFeature[] }
export interface TrailProvenance { buildTimestamp: string; generatedAt: string }
export interface TrailCatalog { name: string; runs: TrailCollection; lifts: TrailCollection; source: TrailProvenance }

const DIFFICULTIES: Record<string, TrailDifficulty> = {
  novice: 'green', easy: 'green', intermediate: 'blue', advanced: 'black', expert: 'double-black', freeride: 'double-black',
};

export function normalizeDifficulty(value?: string | null): TrailDifficulty {
  return value ? (DIFFICULTIES[value.toLowerCase()] ?? 'unknown') : 'unknown';
}

export function getTrailCatalog(slug: string): TrailCatalog | undefined {
  return (rawCatalog.resorts as Record<string, TrailCatalog>)[slug];
}

export const TRAIL_SOURCE = rawCatalog.source;
