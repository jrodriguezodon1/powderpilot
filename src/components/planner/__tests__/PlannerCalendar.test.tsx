import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import { PlannerCalendar } from '@/components/planner/PlannerCalendar';
import type { ResortPlan } from '@/planner/transforms';
import { COLORADO_IKON_RESORTS } from '@/data/resorts';

const dates = Array.from({ length: 14 }, (_, i) => `2026-12-${String(7 + i).padStart(2, '0')}`);
const plan: ResortPlan = { resort: COLORADO_IKON_RESORTS[0]!, days: dates.map((date, i) => ({ date, snowCm: i, score: 70 - i, risk: i === 3 ? 'high' : 'low', confidence: i > 6 ? 'low' : 'high', confidenceReason: 'test', why: 'test', freezeRainRisk: 'low', windRisk: 'low' })) };

describe('PlannerCalendar', () => {
  it('renders all fourteen dates and selects a date', () => {
    let selected = '';
    render(<PlannerCalendar plans={[plan]} dates={dates} selectedDate={dates[0]!} selectedSlug={plan.resort.slug} onSelectDate={(date) => { selected = date; }} onSelectResort={() => undefined} />);
    expect(screen.getAllByRole('columnheader', { name: /Dec/i })).toHaveLength(14);
    fireEvent.click(screen.getAllByRole('button', { name: /Dec 10/i })[0]!);
    expect(selected).toBe('2026-12-10');
    expect(screen.getByText('Extended range')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Arapahoe Basin.*Dec 10.*1.2.*67.*high risk/i })).toBeInTheDocument();
  });
});
