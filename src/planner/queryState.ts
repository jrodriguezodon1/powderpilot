import { COLORADO_IKON_RESORTS } from '@/data/resorts';

export type PlannerLayer = 'score' | 'snow' | 'risk';
export interface PlannerQuery { mountain?: string; date?: string; layer?: PlannerLayer }
const slugs = new Set(COLORADO_IKON_RESORTS.map((resort) => resort.slug));
const layers = new Set<PlannerLayer>(['score', 'snow', 'risk']);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function parsePlannerQuery(search: string): PlannerQuery {
  const params = new URLSearchParams(search);
  const mountain = params.get('mountain');
  const date = params.get('date');
  const layer = params.get('layer') as PlannerLayer | null;
  return {
    ...(mountain && slugs.has(mountain) ? { mountain } : {}),
    ...(date && datePattern.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ? { date } : {}),
    ...(layer && layers.has(layer) ? { layer } : {}),
  };
}

export function clampPlannerQuery(search: string, dates: readonly string[]): PlannerQuery {
  const parsed = parsePlannerQuery(search);
  const date = parsed.date && dates.includes(parsed.date) ? parsed.date : dates[0];
  return { ...parsed, ...(date ? { date } : {}) };
}

export function updatePlannerQuery(search: string, updates: PlannerQuery): string {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(updates)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return `?${params.toString()}`;
}

export function normalizePlannerQuery(search: string, state: PlannerQuery): string {
  const params = new URLSearchParams(search);
  params.delete('mountain');
  params.delete('date');
  params.delete('layer');
  for (const [key, value] of Object.entries(state)) if (value) params.set(key, value);
  return `?${params.toString()}`;
}
