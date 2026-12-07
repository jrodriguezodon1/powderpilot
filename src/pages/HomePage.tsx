import { useCallback, useMemo, useState } from 'react';
import { Snowflake } from 'lucide-react';
import { getResortBySlug } from '@/data/resorts';
import { useFavorites } from '@/hooks/useFavorites';
import { SearchDropdown } from '@/components/SearchDropdown';
import { PowderCard, type PowderCardData } from '@/components/PowderCard';
import './HomePage.css';

export const COLORADO_MVP_SLUGS = [
  'eldora-co',
  'winter-park-co',
  'copper-mountain-co',
  'breckenridge-co',
  'vail-co',
  'steamboat-co',
] as const;

type SortBy = 'score' | 'snow24' | 'snow72' | 'name';

export function HomePage() {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('score');
  const [forecastData, setForecastData] = useState<Map<string, PowderCardData>>(new Map());
  const { toggle, isFav } = useFavorites();

  const resorts = useMemo(() => COLORADO_MVP_SLUGS
    .map(getResortBySlug)
    .filter((resort): resort is NonNullable<typeof resort> => Boolean(resort)), []);

  const onDataLoaded = useCallback((slug: string, data: PowderCardData) => {
    setForecastData((previous) => {
      const next = new Map(previous);
      next.set(slug, data);
      return next;
    });
  }, []);

  const sortedResorts = useMemo(() => [...resorts].sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    const aData = forecastData.get(a.slug);
    const bData = forecastData.get(b.slug);
    if (sortBy === 'snow24') return (bData?.snow24hCm ?? -1) - (aData?.snow24hCm ?? -1);
    if (sortBy === 'snow72') return (bData?.snow72hCm ?? -1) - (aData?.snow72hCm ?? -1);
    return (bData?.score ?? -1) - (aData?.score ?? -1);
  }), [forecastData, resorts, sortBy]);

  return (
    <div className="home">
      <section className="home__hero">
        <div className="home__eyebrow"><Snowflake size={18} /> Colorado forecast intelligence</div>
        <h1 className="home__title">PowderPilot</h1>
        <p className="home__subtitle">Know where to ski tomorrow.</p>
        <SearchDropdown query={query} onQueryChange={setQuery} isFav={isFav} onToggleFavorite={toggle} />
      </section>

      <section className="home__region" aria-labelledby="colorado-comparison-title">
        <div className="home__comparison-header">
          <div>
            <h2 id="colorado-comparison-title">Tomorrow across Colorado</h2>
            <p>Live multi-model forecasts, cross-checked with NWS snowfall guidance.</p>
          </div>
          <div className="home__sort-control">
            <label htmlFor="resort-sort">Sort by</label>
            <select id="resort-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value as SortBy)}>
              <option value="score">Powder Score</option>
              <option value="snow24">Snow: Next 24h</option>
              <option value="snow72">Snow: Next 72h</option>
              <option value="name">Resort name</option>
            </select>
          </div>
        </div>
        <div className="home__grid">
          {sortedResorts.map((resort) => (
            <PowderCard
              key={resort.slug}
              resort={resort}
              isFavorite={isFav(resort.slug)}
              onToggleFavorite={() => toggle(resort.slug)}
              onDataLoaded={onDataLoaded}
              loadDelay={0}
            />
          ))}
        </div>
      </section>

      <section className="home__method" aria-labelledby="method-title">
        <h2 id="method-title">How the Powder Score works</h2>
        <p>
          Powder Score combines next-24-hour snow (50%), next-72-hour snow (25%), wind (15%),
          and rain/freezing level risk (10%). Available inputs are normalized to a transparent 0–100 score;
          confidence reflects input completeness and model coverage.
        </p>
        <p className="home__safety">
          Forecasts are estimates, not a substitute for official avalanche forecasts, resort operations,
          road conditions, closures, or your own safety judgment.
        </p>
      </section>
    </div>
  );
}
