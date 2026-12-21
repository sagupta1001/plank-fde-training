import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Header } from './header';

describe('Header', () => {
  it('renders correctly with WorkBot link and settings link', () => {
    render(<Header />);

    // Assert WorkBot
    const logoLink = screen.getByRole('link', { name: /workbot/i });
    expect(logoLink).toBeDefined();
    expect(logoLink).toHaveAttribute('href', '/');

    // Assert Settings
    const settingsLink = screen.getByRole('link', { name: /settings/i });
    expect(settingsLink).toBeDefined();
    expect(settingsLink).toHaveAttribute('href', '/settings');
  });
});
