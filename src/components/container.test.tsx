import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Container } from './container';

describe('Container', () => {
  it('renders its children and keeps the base classes when extended', () => {
    render(<Container className="py-16">Test content</Container>);
    expect(screen.getByText('Test content')).toHaveClass('max-w-5xl', 'py-16');
  });
});
