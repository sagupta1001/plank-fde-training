import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { submitRequest } from '@/app/requests/new/actions';
import { RequestForm } from './request-form';

vi.mock('@/app/requests/new/actions', () => ({ submitRequest: vi.fn() }));

function renderForm() {
  render(
    <RequestForm
      teams={['operations', 'finance']}
      priorities={[
        { value: 'Low', label: 'low' },
        { value: 'Medium', label: 'normal' },
      ]}
      defaultPriority="Medium"
    />
  );
}

function submit() {
  fireEvent.change(screen.getByLabelText('Title'), {
    target: { value: 'Laptop' },
  });
  fireEvent.change(screen.getByLabelText('Details'), {
    target: { value: 'For a new starter' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }));
}

describe('RequestForm', () => {
  beforeEach(() => {
    vi.mocked(submitRequest).mockReset();
  });

  it('offers the given teams and priorities with the default selected', () => {
    renderForm();
    expect(screen.getByLabelText('Team')).toHaveValue('operations');
    expect(screen.getByLabelText('Priority')).toHaveValue('Medium');
    expect(
      screen.getAllByRole('option').map((option) => option.textContent)
    ).toEqual(['operations', 'finance', 'low', 'normal']);
  });

  it('submits the entered values', async () => {
    vi.mocked(submitRequest).mockResolvedValue(null);
    renderForm();
    submit();

    await waitFor(() => expect(submitRequest).toHaveBeenCalledOnce());
    const formData = vi.mocked(submitRequest).mock.calls[0][1];
    expect(Object.fromEntries(formData)).toEqual({
      title: 'Laptop',
      details: 'For a new starter',
      team: 'operations',
      priority: 'Medium',
    });
  });

  it('attaches a field error to its own field', async () => {
    vi.mocked(submitRequest).mockResolvedValue({
      errors: { title: ['Title is required'] },
      values: { title: '', details: '', team: 'operations', priority: 'Low' },
    });
    renderForm();
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Title is required'
    );
    expect(screen.getByLabelText('Title')).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(screen.getByLabelText('Title')).toHaveAccessibleDescription(
      'Title is required'
    );
    expect(screen.getByLabelText('Details')).not.toHaveAttribute(
      'aria-invalid'
    );
  });

  it('keeps what was entered after an error', async () => {
    vi.mocked(submitRequest).mockResolvedValue({
      error: 'Failed to create request',
      values: {
        title: 'Laptop',
        details: 'For a new starter',
        team: 'finance',
        priority: 'Low',
      },
    });
    renderForm();
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to create request'
    );
    expect(screen.getByLabelText('Title')).toHaveValue('Laptop');
    expect(screen.getByLabelText('Details')).toHaveValue('For a new starter');
    expect(screen.getByLabelText('Team')).toHaveValue('finance');
    expect(screen.getByLabelText('Priority')).toHaveValue('Low');
  });
});
