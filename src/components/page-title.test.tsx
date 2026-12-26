import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { PageTitle } from './page-title';

describe('PageTitle', () => {
  it('renders a level-one heading', () => {
    render(<PageTitle>Requests</PageTitle>);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Requests' })
    ).toBeInTheDocument();
  });
});
