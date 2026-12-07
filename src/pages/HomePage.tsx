import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Layers3, List, Map as MapIcon, MountainSnow, RefreshCw } from 'lucide-react';
import { usePlannerForecasts } from '@/hooks/usePlannerForecasts';
import { buildPlannerDays, buildResortPlan, rankResortPlans } from '@/planner/transforms';
import { clampPlannerQuery, normalizePlannerQuery, updatePlannerQuery, type PlannerLayer } from '@/planner/queryState';
import { COLORADO_IKON_RESORTS } from '@/data/resorts';
import { ComparisonRail } from '@/components/planner/ComparisonRail';
import { DecisionInspector } from '@/components/planner/DecisionInspector';
import { PlannerCalendar } from '@/components/planner/PlannerCalendar';
import { useUnits } from '@/context/UnitsContext';
import { fmtSnow } from '@/utils/weather';
import './HomePage.css';

const ResortMap = lazy(() => import('@/components/planner/ResortMap').then((module) => ({ default: module.ResortMap })));
export const COLORADO_MVP_SLUGS = COLORADO_IKON_RESORTS.map((resort) => resort.slug);

export function HomePage() {
  const dates = useMemo(() => buildPlannerDays(), []);
  const initial = useMemo(() => clampPlannerQuery(window.location.search, dates), [dates]);
  const [selectedDate, setSelectedDateState] = useState(initial.date ?? dates[0]!);
  const [selectedSlug, setSelectedSlugState] = useState(initial.mountain ?? 'winter-park-co');
  const [layer, setLayerState] = useState<PlannerLayer>(initial.layer ?? 'score');
  const [hoveredSlug, setHoveredSlug] = useState<string>();
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');
  const { snow } = useUnits();
  const { results, loading, refetch } = usePlannerForecasts();
  const plans = useMemo(() => results.map((result) => buildResortPlan(result.resort, result.forecast ?? null, dates, result.error)), [dates, results]);
  const ranked = useMemo(() => rankResortPlans(plans, selectedDate), [plans, selectedDate]);
  const selectedPlan = plans.find((plan) => plan.resort.slug === selectedSlug) ?? ranked[0]!;
  const selectedRank = ranked.findIndex((plan) => plan.resort.slug === selectedPlan.resort.slug) + 1;
  const persist = (updates: { mountain?: string; date?: string; layer?: PlannerLayer }) => window.history.replaceState({}, '', `${window.location.pathname}${updatePlannerQuery(window.location.search, updates)}`);
  const setSelectedDate = (date: string) => { setSelectedDateState(date); persist({ date }); };
  const setSelectedSlug = (slug: string) => { setSelectedSlugState(slug); persist({ mountain: slug }); };
  const setLayer = (value: PlannerLayer) => { setLayerState(value); persist({ layer: value }); };
  const selectedDay = selectedPlan.days.find((day) => day.date === selectedDate);
  const loadedCount = results.filter((result) => result.forecast).length;
  const errorCount = results.filter((result) => result.error).length;
  const status = loading ? 'Updating guidance' : loadedCount === 0 ? 'Guidance unavailable' : errorCount > 0 ? `Partial guidance · ${errorCount} unavailable` : 'Guidance current';
  const statusClass = loading ? 'is-loading' : loadedCount === 0 ? 'is-outage' : errorCount > 0 ? 'is-partial' : '';

  useEffect(() => {
    const normalized = normalizePlannerQuery(window.location.search, initial);
    if (normalized !== window.location.search) window.history.replaceState({}, '', `${window.location.pathname}${normalized}`);
    const onPopState = () => {
      const next = clampPlannerQuery(window.location.search, dates);
      setSelectedDateState(next.date ?? dates[0]!);
      setSelectedSlugState(next.mountain ?? 'winter-park-co');
      setLayerState(next.layer ?? 'score');
      const query = normalizePlannerQuery(window.location.search, next);
      if (query !== window.location.search) window.history.replaceState({}, '', `${window.location.pathname}${query}`);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [dates, initial]);

  return <div className="decision-home">
    <header className="planner-header">
      <div className="planner-brand"><span><img src="/powderpilot-icon.svg" alt=""/></span><div><strong>PowderPilot</strong><small>Colorado morning guide</small></div></div>
      <div className="planner-verdict"><span>Morning call</span><strong>{ranked[0]?.resort.name ? `${ranked[0].resort.name} is ${selectedDate === dates[0] ? 'today’s' : 'the'} best call` : 'Building your morning call…'}</strong><em>{ranked[0]?.days.find((day) => day.date === selectedDate)?.why ?? 'Building the 14-day decision set…'}</em></div>
      <div className="planner-status"><span className={statusClass}/><div><strong>{status}</strong><small>Open-Meteo · 6am–6am Mountain Time</small></div><button onClick={refetch} aria-label="Refresh forecasts"><RefreshCw size={15}/></button></div>
    </header>

    <div className="mobile-view-toggle" role="group" aria-label="Planner view"><button aria-pressed={mobileView === 'map'} className={mobileView === 'map' ? 'is-active' : ''} onClick={() => setMobileView('map')}><MapIcon size={15}/> Map</button><button aria-pressed={mobileView === 'list'} className={mobileView === 'list' ? 'is-active' : ''} onClick={() => setMobileView('list')}><List size={15}/> List</button></div>

    <section className={`decision-stage mobile-${mobileView}`}>
      <ComparisonRail plans={ranked} date={selectedDate} selectedSlug={selectedPlan.resort.slug} hoveredSlug={hoveredSlug} onSelect={setSelectedSlug} onHover={setHoveredSlug}/>
      <div className="map-stage">
        <div className="map-stage__controls"><div><CalendarDays size={14}/><span>{new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span></div><div className="layer-switch" role="group" aria-label="Map layer"><Layers3 size={13}/>{(['score', 'snow', 'risk'] as const).map((value) => <button key={value} aria-pressed={layer === value} className={layer === value ? 'is-active' : ''} onClick={() => setLayer(value)}>{value}</button>)}</div></div>
        <Suspense fallback={<div className="map-loading"><MountainSnow/> Loading alpine map…</div>}><ResortMap plans={plans} date={selectedDate} selectedSlug={selectedPlan.resort.slug} layer={layer} onSelect={setSelectedSlug} onHover={setHoveredSlug}/></Suspense>
        {selectedDay && <div className="map-summary"><span>Selected</span><strong>{selectedPlan.resort.name}</strong><b>{selectedDay.score ?? '—'}</b><small>{selectedDay.snowCm === undefined ? '—' : fmtSnow(selectedDay.snowCm, snow)} · {selectedDay.confidence} confidence</small></div>}
      </div>
      <DecisionInspector plan={selectedPlan} date={selectedDate} rank={selectedRank}/>
    </section>

    <PlannerCalendar plans={plans} dates={dates} selectedDate={selectedDate} selectedSlug={selectedPlan.resort.slug} onSelectDate={setSelectedDate} onSelectResort={setSelectedSlug}/>
    <footer className="planner-footnote"><span>Modeled guidance, not operational advice.</span><span>Verify avalanche, road and resort operations before travel.</span></footer>
  </div>;
}
