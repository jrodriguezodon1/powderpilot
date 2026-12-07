import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Resort } from '@/types';
import { fetchMultiModelForecast } from '@/data/openmeteo';
import { fetchNWSSnowfall } from '@/data/nws';
import { modelsForCountry } from '@/utils/modelAverage';
import { calculatePowderScore, getNwsBlendedRollingForecastMetrics, type PowderScoreResult } from '@/utils/powderScore';
import { fmtSnow } from '@/utils/weather';
import { useUnits } from '@/context/UnitsContext';
import './PowderCard.css';

export interface PowderCardData extends PowderScoreResult {
  snow24hCm: number;
  snow72hCm: number;
  fetchedAt: string;
  /** NWS product timestamp, retained separately from fetch completion time. */
  nwsUpdatedAt?: string;
}

interface Props {
  resort: Resort;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onDataLoaded?: (slug: string, data: PowderCardData) => void;
  loadDelay?: number;
  referenceTime?: Date;
}

export function PowderCard({ resort, isFavorite, onToggleFavorite, onDataLoaded, loadDelay = 0, referenceTime }: Props) {
  const [data, setData] = useState<PowderCardData | null>(null);
  const [failed, setFailed] = useState(false);
  const { snow } = useUnits();

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const models = modelsForCountry(resort.country);
          const [forecast, nwsSnowfall] = await Promise.all([
            fetchMultiModelForecast(
              resort.lat, resort.lon, resort.elevation.mid, 'mid', models, 4, 0, 'GMT', controller.signal,
            ),
            fetchNWSSnowfall(resort.lat, resort.lon, controller.signal).catch((error) => {
              if (controller.signal.aborted) throw error;
              return [];
            }),
          ]);
          const now = referenceTime ?? new Date();
          const rolling = getNwsBlendedRollingForecastMetrics(
            forecast.hourly,
            resort.elevation.mid,
            now,
            nwsSnowfall,
            forecast.utcOffsetSeconds,
          );
          const result = calculatePowderScore({
            ...rolling,
            modelCount: forecast.modelCount ?? 1,
          });
          const next = {
            ...result,
            snow24hCm: rolling.snow24hCm,
            snow72hCm: rolling.snow72hCm,
            fetchedAt: new Date().toISOString(),
            nwsUpdatedAt: nwsSnowfall.find((interval) => interval.sourceUpdatedAt)?.sourceUpdatedAt,
          };
          if (!cancelled) {
            setData(next);
            onDataLoaded?.(resort.slug, next);
          }
        } catch {
          if (!cancelled) setFailed(true);
        }
      })();
    }, loadDelay);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer); };
  }, [loadDelay, onDataLoaded, referenceTime, resort]);

  return (
    <article className="powder-card" aria-label={`${resort.name} forecast`}>
      <Link className="powder-card__link" to={`/resort/${resort.slug}`}>
        <header className="powder-card__header">
          <div><h3>{resort.name}</h3><span>{resort.region}</span></div>
        </header>
        {!data && !failed && <div className="powder-card__loading" aria-label="Loading forecast">Loading forecast…</div>}
        {failed && <div className="powder-card__loading">Forecast unavailable</div>}
        {data && <>
          <div className="powder-card__score"><strong>{data.score}</strong><span>Powder Score</span><em>{data.confidence} confidence</em></div>
          <dl className="powder-card__metrics">
            <div><dt>Next 24h</dt><dd>{fmtSnow(data.snow24hCm, snow)}</dd></div>
            <div><dt>Next 72h</dt><dd>{fmtSnow(data.snow72hCm, snow)}</dd></div>
            <div><dt>Wind risk</dt><dd>{data.windRisk}</dd></div>
            <div><dt>Rain / freeze</dt><dd>{data.freezeRainRisk}</dd></div>
          </dl>
          <p className="powder-card__why">{data.why}</p>
          <div className="powder-card__timestamps">
            <p className="powder-card__updated">Fetched {new Date(data.fetchedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
            {data.nwsUpdatedAt && (
              <p className="powder-card__nws-updated">NWS guidance {new Date(data.nwsUpdatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
            )}
          </div>
        </>}
      </Link>
      <button
        className={`powder-card__favorite ${isFavorite ? 'active' : ''}`}
        aria-label={`${isFavorite ? 'Remove' : 'Add'} ${resort.name} ${isFavorite ? 'from' : 'to'} favorites`}
        onClick={onToggleFavorite}
      ><Star size={18} fill={isFavorite ? 'currentColor' : 'none'} /></button>
    </article>
  );
}
