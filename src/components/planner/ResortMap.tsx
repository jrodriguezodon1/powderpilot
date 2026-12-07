import Map, { Marker, NavigationControl } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MAP_STYLE_URL } from '@/config/map';
import { useUnits } from '@/context/UnitsContext';
import type { PlannerLayer } from '@/planner/queryState';
import type { ResortPlan } from '@/planner/transforms';
import { fmtSnow } from '@/utils/weather';

const ASPEN_OFFSETS: Record<string, [number, number]> = {
  'aspen-mountain-co': [-24, -10],
  'aspen-highlands-co': [18, -28],
  'buttermilk-co': [30, 8],
  'snowmass-co': [-18, 22],
};

export function ResortMap({ plans, date, selectedSlug, layer, onSelect, onHover }: { plans: ResortPlan[]; date: string; selectedSlug: string; layer: PlannerLayer; onSelect: (slug: string) => void; onHover?: (slug?: string) => void }) {
  const { snow } = useUnits();
  return <div className="resort-map" data-layer={layer}><Map initialViewState={{ longitude: -106.28, latitude: 39.62, zoom: 6.55, pitch: 24, bearing: -8 }} mapStyle={MAP_STYLE_URL} attributionControl={{ compact: true }} maxZoom={12} minZoom={5}>
    <NavigationControl position="bottom-right" showCompass={false}/>
    {plans.map((plan) => {
      const day = plan.days.find((item) => item.date === date);
      const selected = plan.resort.slug === selectedSlug;
      const riskValue = day?.risk === 'high' ? '!' : day?.risk === 'moderate' ? '•' : day?.risk === 'low' ? '✓' : '?';
      const snowValue = day?.snowCm === undefined ? undefined : fmtSnow(day.snowCm, snow);
      const value = layer === 'score' ? day?.score : layer === 'snow' ? snowValue : riskValue;
      const accessibleName = layer === 'snow' ? `Select ${plan.resort.name}: ${snowValue ?? '—'}` : `Select ${plan.resort.name}`;
      return <Marker key={plan.resort.slug} longitude={plan.resort.lon} latitude={plan.resort.lat} anchor="center" offset={ASPEN_OFFSETS[plan.resort.slug] ?? [0, 0]}>
        <button className={`map-marker ${selected ? 'is-selected' : ''} risk-${day?.risk ?? 'unknown'}`} aria-label={accessibleName} aria-pressed={selected} onClick={() => onSelect(plan.resort.slug)} onMouseEnter={() => onHover?.(plan.resort.slug)} onMouseLeave={() => onHover?.()}><span>{value ?? '—'}</span>{selected && <small>{plan.resort.name.replace(' Mountain', '').replace(' (Ajax)', '')}</small>}</button>
      </Marker>;
    })}
  </Map></div>;
}
