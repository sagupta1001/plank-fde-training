import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetEverything, forgetMemory } from '@/app/settings/actions';
import type { StoredMemory } from '@/lib/memory';
import { MemoryList } from './memory-list';

vi.mock('@/app/settings/actions', () => ({
  forgetMemory: vi.fn(),
  forgetEverything: vi.fn(),
}));

const memories: StoredMemory[] = [
  { id: 'id-1', kind: 'entity', text: 'The person runs the support team.' },
  { id: 'id-2', kind: 'preference', text: 'The person prefers short answers.' },
];

beforeEach(() => {
  vi.mocked(forgetMemory).mockReset();
  vi.mocked(forgetEverything).mockReset();
});

describe('MemoryList', () => {
  it('groups the memories by kind, without empty groups', () => {
    render(<MemoryList memories={memories} />);

    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.map(({ textContent }) => textContent)).toEqual([
      'Preferences',
      'People, teams and systems',
    ]);
    const preferences = screen.getByRole('region', { name: 'Preferences' });
    expect(
      within(preferences)
        .getAllByRole('listitem')
        .map((item) => item.firstChild?.textContent)
    ).toEqual(['The person prefers short answers.']);
  });

  it('forgets the memory of the clicked button', async () => {
    render(<MemoryList memories={memories} />);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Forget: The person runs the support team.',
      })
    );
    await waitFor(() => expect(forgetMemory).toHaveBeenCalledOnce());
    expect(vi.mocked(forgetMemory).mock.calls[0][0]).toBe('id-1');
    expect(forgetEverything).not.toHaveBeenCalled();
  });

  it('forgets everything', async () => {
    render(<MemoryList memories={memories} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forget everything' }));
    await waitFor(() => expect(forgetEverything).toHaveBeenCalledOnce());
    expect(forgetMemory).not.toHaveBeenCalled();
  });

  it('says so when there is nothing to forget', () => {
    render(<MemoryList memories={[]} />);
    expect(screen.getByText(/remembers nothing/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
