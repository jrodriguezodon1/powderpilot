import { describe, it, expect } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/App';
import { renderWithProviders } from '@/test/test-utils';

describe('App', () => {
  it('renders the home page at /', () => {
    renderWithProviders(<App />, { initialEntries: ['/'] });
    // Search bar should be present on home page
    expect(screen.getByPlaceholderText('Search resorts…')).toBeInTheDocument();
  });

  it('renders footer on every page', () => {
    renderWithProviders(<App />, { initialEntries: ['/'] });
    expect(screen.getByText(/open-meteo/i)).toBeInTheDocument();
  });

  it('makes favorites reachable from visible navigation', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { initialEntries: ['/'] });

    await user.click(screen.getByRole('link', { name: /favorites/i }));

    expect(screen.getByRole('heading', { name: /my favorites/i })).toBeInTheDocument();
  });
});
