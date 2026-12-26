import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Footer } from './footer';

describe('Footer', () => {
  it('renders the copyright and its links', () => {
    render(<Footer />);
    expect(screen.getByRole('contentinfo')).toHaveTextContent('© 2026 WorkBot');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/admin/settings'
    );
    expect(screen.getByRole('link', { name: 'Health check' })).toHaveAttribute(
      'href',
      '/api/health'
    );
  });
});
