import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Header } from './header';

describe('Header', () => {
  it('renders correctly with WorkBot and navigation links', () => {
    render(<Header />);

    // Assert WorkBot
    const logoLink = screen.getByRole('link', { name: /workbot/i });
    expect(logoLink).toBeDefined();
    expect(logoLink).toHaveAttribute('href', '/');

    // Assert navigation
    expect(screen.getByRole('link', { name: 'Chat' })).toHaveAttribute(
      'href',
      '/chat'
    );
    expect(screen.getByRole('link', { name: 'Requests' })).toHaveAttribute(
      'href',
      '/requests'
    );
    expect(screen.getByRole('link', { name: 'Policies' })).toHaveAttribute(
      'href',
      '/policies'
    );
    expect(screen.getByRole('link', { name: 'Dashboards' })).toHaveAttribute(
      'href',
      '/dashboards'
    );
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute(
      'href',
      '/admin'
    );
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings'
    );
  });
});
