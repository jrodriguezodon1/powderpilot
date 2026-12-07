import { describe, it, expect } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { renderWithProviders } from '@/test/test-utils';

describe('App', () => {
  it('renders the decision workspace at /', () => {
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getByText('Morning dispatch')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /14-day decision matrix/i })).toBeInTheDocument();
  });

  it('keeps weather source attribution on the home page', () => {
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getAllByText(/open-meteo/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/NWS/i).length).toBeGreaterThan(0);
  });

  it('makes favorites reachable from visible navigation', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { initialEntries: ['/'] });

    await user.click(screen.getByRole('link', { name: /favorites/i }));

    expect(screen.getByRole('heading', { name: /my favorites/i })).toBeInTheDocument();
  });
});
