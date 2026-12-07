import type { ResortPlan } from '@/planner/transforms';
import { useUnits } from '@/context/UnitsContext';
import { fmtSnow } from '@/utils/weather';

interface Props { plans: ResortPlan[]; dates: string[]; selectedDate: string; selectedSlug: string; onSelectDate: (date: string) => void; onSelectResort: (slug: string) => void }
const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fullDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
export function PlannerCalendar({ plans, dates, selectedDate, selectedSlug, onSelectDate, onSelectResort }: Props) {
  const { snow } = useUnits();
  return <section className="calendar" aria-labelledby="calendar-title">
    <div className="calendar__title"><div><span>WHEN TO GO</span><h2 id="calendar-title">14-day decision matrix</h2></div><p>6am–6am ski days · swipe for week 2</p></div>
    <div className="date-rail" aria-label="Choose forecast date">{dates.map((date, index) => {
      const day = plans.find((plan) => plan.resort.slug === selectedSlug)?.days.find((item) => item.date === date);
      const status = index >= 7 ? 'extended range, low confidence' : `${day?.confidence ?? 'low'} confidence`;
      return <button key={date} className={date === selectedDate ? 'is-selected' : ''} onClick={() => onSelectDate(date)} aria-pressed={date === selectedDate} aria-label={`${fullDate(date)}, ${day?.snowCm === undefined ? 'snow unavailable' : fmtSnow(day.snowCm, snow)}, score ${day?.score ?? 'unavailable'}, ${day?.risk ?? 'unknown'} risk, ${status}`}><small>{index === 0 ? 'Tomorrow' : new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })}</small><strong>{dateLabel(date)}</strong><b>{day?.snowCm === undefined ? '—' : fmtSnow(day.snowCm, snow)}</b><span>{index >= 7 ? 'WEEK 2 · LOW' : `SCORE ${day?.score ?? '—'}`}</span></button>;
    })}</div>
    <div className="matrix-wrap"><table className="matrix"><thead><tr><th>Mountain</th>{dates.map((date, index) => <th role="columnheader" key={date}><button onClick={() => onSelectDate(date)} aria-label={fullDate(date)} aria-pressed={date === selectedDate}><span>{index === 0 ? 'TMRW' : new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}</span><strong>{dateLabel(date)}</strong>{index === 7 && <em>Extended range</em>}</button></th>)}</tr></thead><tbody>{plans.map((plan) => <tr key={plan.resort.slug} className={plan.resort.slug === selectedSlug ? 'is-selected' : ''}><th><button onClick={() => onSelectResort(plan.resort.slug)}>{plan.resort.name}</button></th>{dates.map((date) => { const day = plan.days.find((item) => item.date === date); const snowText = day?.snowCm === undefined ? 'snow unavailable' : fmtSnow(day.snowCm, snow); return <td key={date} className={`${date === selectedDate ? 'is-date' : ''} risk-${day?.risk ?? 'unknown'}`}><button onClick={() => { onSelectResort(plan.resort.slug); onSelectDate(date); }} aria-label={`${plan.resort.name}, ${dateLabel(date)}, ${snowText}, score ${day?.score ?? 'unavailable'}, ${day?.risk ?? 'unknown'} risk`}><strong>{day?.snowCm === undefined ? '—' : fmtSnow(day.snowCm, snow)}</strong><span>{day?.score ?? '—'}</span><i className={`confidence-bar confidence-bar--${day?.confidence ?? 'low'}`}/></button></td>; })}</tr>)}</tbody></table></div>
  </section>;
}
