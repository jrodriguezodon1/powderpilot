import { Wind } from 'lucide-react';
import type { ResortPlan } from '@/planner/transforms';
import { useUnits } from '@/context/UnitsContext';
import { fmtSnow } from '@/utils/weather';
import { useUserLocation } from '@/location/locationState';
import { haversineKm } from '@/data/resorts';

export function ComparisonRail({ plans, date, selectedSlug, hoveredSlug, onSelect, onHover }: { plans: ResortPlan[]; date: string; selectedSlug: string; hoveredSlug?: string; onSelect: (slug: string) => void; onHover: (slug?: string) => void }) {
  const { snow, units } = useUnits(); const location=useUserLocation();
  const wind=(value:number|undefined)=>value===undefined?'—':`${Math.round(units==='imperial'?value*.621371:value)} ${units==='imperial'?'mph':'km/h'}`;
  const distance=(plan:ResortPlan)=>{if(!location.coordinates)return '';const km=haversineKm(location.coordinates.latitude,location.coordinates.longitude,plan.resort.lat,plan.resort.lon);return `${Math.round(units==='imperial'?km*.621371:km)} ${units==='imperial'?'mi':'km'} air`;};
  return <aside className="rank-rail" aria-label="Ranked mountains"><div className="rank-rail__header"><span>Morning dispatch</span><strong>Ranked for selected day</strong></div><div className="rank-rail__list">{plans.map((plan,index)=>{const day=plan.days.find(item=>item.date===date);return <button key={plan.resort.slug} aria-pressed={selectedSlug===plan.resort.slug} className={`${selectedSlug===plan.resort.slug?'is-selected':''} ${hoveredSlug===plan.resort.slug?'is-hovered':''}`} onClick={()=>onSelect(plan.resort.slug)} onMouseEnter={()=>onHover(plan.resort.slug)} onMouseLeave={()=>onHover()}><b>{String(index+1).padStart(2,'0')}</b><div className="rank-rail__name"><strong>{plan.resort.name}</strong><span>{distance(plan)||plan.error||day?.why||'Loading forecast guidance…'}</span></div><div className="rank-rail__snow"><strong>{day?.snowCm===undefined?'—':fmtSnow(day.snowCm,snow)}</strong><span><Wind size={11}/>{wind(day?.gustKph)}</span></div><div className={`rank-rail__score risk-${day?.risk??'unknown'}`}><strong>{day?.score??'—'}</strong><span>{day?.confidence??'low'}</span></div></button>})}</div></aside>;
}
