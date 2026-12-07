import { useEffect, useRef, useState } from 'react';
import Map, { Marker, NavigationControl, type MapRef } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import { LocateFixed, RotateCcw } from 'lucide-react';
import { MAP_STYLE_URL } from '@/config/map';
import { configureMapWorker } from '@/config/mapWorker';
import { useUnits } from '@/context/UnitsContext';
import { useUserLocation } from '@/location/locationState';
import type { PlannerLayer } from '@/planner/queryState';
import type { ResortPlan } from '@/planner/transforms';
import { fmtSnow } from '@/utils/weather';

configureMapWorker();
const ASPEN_OFFSETS: Record<string, [number, number]> = { 'aspen-mountain-co': [-24,-10], 'aspen-highlands-co':[18,-28], 'buttermilk-co':[30,8], 'snowmass-co':[-18,22] };

export function ResortMap({ plans, date, selectedSlug, layer, onSelect, onHover }: { plans: ResortPlan[]; date: string; selectedSlug: string; layer: PlannerLayer; onSelect: (slug: string) => void; onHover?: (slug?: string) => void }) {
  const { snow } = useUnits();
  const location = useUserLocation();
  const mapRef = useRef<MapRef>(null);
  const [mapState, setMapState] = useState<'loading'|'ready'|'error'>('loading');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { if (mapState !== 'loading') return; const timeout = window.setTimeout(() => setMapState('error'), 5000); return () => window.clearTimeout(timeout); }, [mapState, retryKey]);
  const locate = () => {
    if (!location.coordinates) { location.requestLocation(); return; }
    mapRef.current?.flyTo({ center: [location.coordinates.longitude, location.coordinates.latitude], zoom: 10, duration: 900 });
  };
  return <div className="resort-map" data-layer={layer}>
    {mapState === 'loading' && <div className="map-state" role="status">Loading map detail…</div>}
    {mapState === 'error' && <div className="map-state map-state--error" role="alert">Map detail could not load.<button onClick={() => { setMapState('loading'); setRetryKey((k) => k+1); }}><RotateCcw size={14}/> Retry</button></div>}
    <Map key={retryKey} ref={mapRef} initialViewState={{ longitude:-106.28, latitude:39.62, zoom:6.55, pitch:18, bearing:-8 }} mapStyle={MAP_STYLE_URL} attributionControl={{ compact:true }} maxZoom={17} minZoom={5} onLoad={() => setMapState('ready')} onError={() => setMapState('error')}>
      <NavigationControl position="bottom-right" showCompass={false}/>
      <button className="map-locate" onClick={locate} aria-label={location.coordinates ? 'Recenter map on my location' : 'Show my location'}><LocateFixed size={17}/></button>
      {location.coordinates && <Marker longitude={location.coordinates.longitude} latitude={location.coordinates.latitude} anchor="center"><span className="user-location" role="img" aria-label={`Your location, accurate within ${Math.round(location.coordinates.accuracy)} meters`}><i/></span></Marker>}
      {plans.map((plan) => { const day=plan.days.find((item)=>item.date===date); const selected=plan.resort.slug===selectedSlug; const riskValue=day?.risk==='high'?'!':day?.risk==='moderate'?'•':day?.risk==='low'?'✓':'?'; const snowValue=day?.snowCm===undefined?undefined:fmtSnow(day.snowCm,snow); const value=layer==='score'?day?.score:layer==='snow'?snowValue:riskValue; const accessibleName=layer==='snow'?`Select ${plan.resort.name}: ${snowValue??'—'}`:`Select ${plan.resort.name}`; return <Marker key={plan.resort.slug} longitude={plan.resort.lon} latitude={plan.resort.lat} anchor="center" offset={ASPEN_OFFSETS[plan.resort.slug]??[0,0]}><button className={`map-marker ${selected?'is-selected':''} risk-${day?.risk??'unknown'}`} aria-label={accessibleName} aria-pressed={selected} onClick={()=>onSelect(plan.resort.slug)} onMouseEnter={()=>onHover?.(plan.resort.slug)} onMouseLeave={()=>onHover?.()}><span>{value??'—'}</span>{selected&&<small>{plan.resort.name.replace(' Mountain','').replace(' (Ajax)','')}</small>}</button></Marker>; })}
    </Map>
    <span className="sr-only" aria-live="polite">{location.message}</span>
  </div>;
}
