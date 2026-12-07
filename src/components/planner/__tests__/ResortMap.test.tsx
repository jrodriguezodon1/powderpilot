import { beforeEach, describe, expect, it, mock } from 'bun:test';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { UnitsProvider } from '@/context/UnitsContext';

let mapProps: { onLoad?: () => void; onError?: () => void } = {};
mock.module('react-map-gl/maplibre', () => ({
  default: ({ children, ...props }: { children: React.ReactNode; onLoad?: () => void; onError?: () => void }) => { mapProps = props; return <div data-testid="map">{children}</div>; },
  Marker: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  NavigationControl: () => <div />,
}));

const { ResortMap } = await import('@/components/planner/ResortMap');
import { COLORADO_IKON_RESORTS } from '@/data/resorts';
import type { ResortPlan } from '@/planner/transforms';
const plans: ResortPlan[] = COLORADO_IKON_RESORTS.map((resort) => ({ resort, days: [{ date: '2026-12-07', snowCm: 8, score: 72, risk: 'low', confidence: 'high', confidenceReason: 'test', why: 'test', freezeRainRisk: 'low', windRisk: 'low' }] }));

beforeEach(() => localStorage.clear());

describe('ResortMap', () => {
  it('shows a retryable error after five seconds unless the map load event fires', () => {
    const original = window.setTimeout;
    let timeout: (() => void) | undefined;
    window.setTimeout = ((callback: TimerHandler) => { timeout = callback as () => void; return 1; }) as typeof window.setTimeout;
    render(<ResortMap plans={plans} date="2026-12-07" selectedSlug="eldora-co" layer="score" onSelect={() => undefined} />);
    expect(screen.getByRole('status')).toHaveTextContent(/loading map/i);
    act(() => timeout?.());
    expect(screen.getByRole('alert')).toHaveTextContent(/could not load/i);
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    window.setTimeout = original;
  });

  it('becomes ready only after the map load event', () => {
    render(<ResortMap plans={plans} date="2026-12-07" selectedSlug="eldora-co" layer="score" onSelect={() => undefined} />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => mapProps.onLoad?.());
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders nine synchronized markers and selects by click', () => {
    let selected = '';
    render(<ResortMap plans={plans} date="2026-12-07" selectedSlug="eldora-co" layer="score" onSelect={(slug) => { selected = slug; }} />);
    expect(screen.getAllByRole('button', { name: /^Select / })).toHaveLength(9);
    fireEvent.click(screen.getByRole('button', { name: /Select Snowmass/i }));
    expect(selected).toBe('snowmass-co');
    expect(screen.getByRole('button', { name: /Select Eldora/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Select Snowmass/i })).not.toHaveTextContent('Snowmass');
  });

  it('shows an unknown risk marker instead of a safe checkmark', () => {
    const unavailable = [{ ...plans[0]!, days: [{ ...plans[0]!.days[0]!, risk: 'unknown' as const }] }];
    render(<ResortMap plans={unavailable} date="2026-12-07" selectedSlug="none" layer="risk" onSelect={() => undefined} />);
    const marker = screen.getByRole('button', { name: /Select Arapahoe Basin/i });
    expect(marker).toHaveTextContent('?');
    expect(marker).not.toHaveTextContent('✓');
  });

  it('formats snow markers in imperial units for text and accessible names', () => {
    render(<UnitsProvider><ResortMap plans={[plans[0]!]} date="2026-12-07" selectedSlug="none" layer="snow" onSelect={() => undefined} /></UnitsProvider>);

    expect(screen.getByText('3.1"')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Select ${plans[0]!.resort.name}: 3.1"` })).toBeInTheDocument();
  });

  it('formats snow markers in metric units for text and accessible names', () => {
    localStorage.setItem('pow_units', 'metric');
    render(<UnitsProvider><ResortMap plans={[plans[0]!]} date="2026-12-07" selectedSlug="none" layer="snow" onSelect={() => undefined} /></UnitsProvider>);

    expect(screen.getByText('8.0cm')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Select ${plans[0]!.resort.name}: 8.0cm` })).toBeInTheDocument();
  });
});
