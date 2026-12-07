import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DecisionInspector } from '@/components/planner/DecisionInspector';
import { UnitsProvider } from '@/context/UnitsContext';
import { COLORADO_IKON_RESORTS } from '@/data/resorts';
import type { ResortPlan } from '@/planner/transforms';

const resort = COLORADO_IKON_RESORTS[5]!;
const plan: ResortPlan = { resort, fetchedAt: '2026-12-06T12:00:00Z', days: [{ date: '2026-12-07', snowCm: 12, openingSnowCm: 6, snow72Cm: 30, snow7dCm: 55, windKph: 22, gustKph: 40, score: 84, risk: 'low', confidence: 'high', confidenceReason: 'Three models agree.', why: 'Strong 24h snow; manageable weather risks.', freezeRainRisk: 'low', windRisk: 'low' }] };

describe('DecisionInspector', () => {
  it('shows decision evidence and every available official link', () => {
    render(<UnitsProvider><MemoryRouter><DecisionInspector plan={plan} date="2026-12-07" rank={1} /></MemoryRouter></UnitsProvider>);
    expect(screen.getByText('Why it wins')).toBeInTheDocument();
    expect(screen.getByText('84')).toBeInTheDocument();
    expect(screen.getByText(/Three models agree/)).toBeInTheDocument();
    for (const name of ['Official site', 'Snow report', 'Live cams', 'Full forecast']) expect(screen.getByRole('link', { name })).toBeInTheDocument();
    expect(screen.getByText(/Open-Meteo/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open-Meteo source/i })).toHaveAttribute('href', expect.stringContaining('open-meteo.com'));
    expect(screen.getByRole('link', { name: /Weather.gov source/i })).toHaveAttribute('href', expect.stringContaining('weather.gov'));
    expect(screen.getByText('4.7"')).toBeInTheDocument();
    expect(screen.getByText(/14 mph/)).toBeInTheDocument();
    expect(screen.queryByText(/km\/h/)).toBeNull();
    expect(screen.queryByText(/official observed/i)).toBeNull();
  });

  it('labels rationale for recommendations below first place', () => {
    render(<UnitsProvider><MemoryRouter><DecisionInspector plan={plan} date="2026-12-07" rank={2} /></MemoryRouter></UnitsProvider>);

    expect(screen.getByText('Decision rationale')).toBeInTheDocument();
    expect(screen.queryByText('Why it wins')).toBeNull();
  });
});
