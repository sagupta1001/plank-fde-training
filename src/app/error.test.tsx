import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ErrorPage from './error';

describe('ErrorPage', () => {
  it('shows the digest but not the message, and retries on request', () => {
    const retry = vi.fn();
    const error = Object.assign(new Error('secret detail'), { digest: '123' });
    render(<ErrorPage error={error} retry={retry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Error reference: 123');
    expect(screen.queryByText(/secret detail/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('accepts a thrown value that is not an Error', () => {
    render(<ErrorPage error="oops" retry={vi.fn()} />);

    expect(
      screen.getByRole('heading', { name: 'Something went wrong' })
    ).toBeVisible();
    expect(screen.queryByText(/Error reference/)).not.toBeInTheDocument();
  });
});
