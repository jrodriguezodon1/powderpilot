import { Link } from 'react-router-dom';
import { useState } from 'react';
import { ExternalLink, Wind, Snowflake, Gauge, Radio, ChevronDown } from 'lucide-react';
import type { ResortPlan } from '@/planner/transforms';
import { useUnits } from '@/context/UnitsContext';
import { fmtSnow } from '@/utils/weather';
import { getTrailCatalog } from '@/data/trails';

const fmtWind = (kph: number | undefined, imperial: boolean) => kph === undefined ? '—' : `${Math.round(imperial ? kph * 0.621371 : kph)} ${imperial ? 'mph' : 'km/h'}`;

export function DecisionInspector({ plan, date, rank }: { plan: ResortPlan; date: string; rank: number }) {
  const day = plan.days.find((item) => item.date === date);
  const resort = plan.resort;
  const trails = getTrailCatalog(resort.slug);
  const { snow, units } = useUnits();
  const [expanded, setExpanded] = useState(false);
  if (!day) return null;
  const snowValue = (value: number | undefined) => value === undefined ? '—' : fmtSnow(value, snow);
  return <aside className={`inspector ${expanded ? 'is-expanded' : ''}`} aria-label={`${resort.name} decision details`}>
    <div className="inspector__topline"><span>#{rank} recommendation</span><span className={`confidence confidence--${day.confidence}`}>{day.confidence} confidence</span></div>
    <div className="inspector__heading"><div><p>{new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p><h2>{resort.name}</h2></div><strong className="inspector__score">{day.score ?? '—'}</strong></div>
    <div className="inspector__why"><span>{rank === 1 ? 'Why it wins' : 'Decision rationale'}</span><p>{day.why}</p></div>
    <div className="inspector__metrics">
      <div><Snowflake size={15}/><span>Opening</span><strong>{snowValue(day.openingSnowCm)}</strong></div>
      <div><Snowflake size={15}/><span>Ski day</span><strong>{snowValue(day.snowCm)}</strong></div>
      <div><Gauge size={15}/><span>Prior 72h</span><strong>{snowValue(day.snow72Cm)}</strong></div>
      <div><Gauge size={15}/><span>Prior 7d</span><strong>{snowValue(day.snow7dCm)}</strong></div>
    </div>
    <button className="inspector__expand" type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? 'Less evidence' : 'More evidence'} <ChevronDown size={15}/></button>
    <div className="inspector__evidence">
      <div className="inspector__riskline"><span className={`risk-dot risk-dot--${day.risk}`}/><div><strong>{day.risk === 'unknown' ? 'Risk unavailable' : day.risk === 'low' ? 'Risks controlled' : `${day.risk} risk`}</strong><p><Wind size={13}/> Summit {fmtWind(day.windKph, units === 'imperial')} / gust {fmtWind(day.gustKph, units === 'imperial')} · Freeze/rain {day.freezeRainRisk}</p></div></div>
      <div className="inspector__confidence"><Radio size={14}/><p><strong>{day.confidence} confidence</strong> — {day.confidenceReason}</p></div>
      <nav className="inspector__links" aria-label="Mountain links">
        {resort.website && <a href={resort.website} target="_blank" rel="noreferrer">Official site <ExternalLink size={12}/></a>}
        {resort.snowReportUrl && <a href={resort.snowReportUrl} target="_blank" rel="noreferrer">Snow report <ExternalLink size={12}/></a>}
        {resort.camsUrl && <a href={resort.camsUrl} target="_blank" rel="noreferrer">Live cams <ExternalLink size={12}/></a>}
        <Link to={`/resort/${resort.slug}`}>Full forecast</Link>
        {trails && <Link to={`/trails/${resort.slug}`}>Explore trail map · {trails.runs.features.filter((feature) => feature.properties.name).length} runs / {trails.lifts.features.filter((feature) => feature.properties.name).length} lifts</Link>}
      </nav>
      <p className="inspector__sources">Modeled guidance from <a aria-label="Open-Meteo source" href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Open-Meteo</a>. Cross-check official guidance at <a aria-label="Weather.gov source" href="https://www.weather.gov/" target="_blank" rel="noreferrer">Weather.gov</a>. Resort links are evidence; modeled snowfall is not an official observation.</p>
    </div>
  </aside>;
}
