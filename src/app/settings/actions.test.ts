import { refresh } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '@/lib/db';
import { listMemories, remember } from '@/lib/memory';
import { visitorId } from '@/lib/visitor';
import { forgetEverything, forgetMemory } from './actions';

vi.mock('@/lib/visitor', () => ({ visitorId: vi.fn() }));
vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  refresh: vi.fn(),
}));

const texts = async (visitor: string) =>
  (await listMemories(visitor)).map(({ text }) => text).sort();

beforeEach(async () => {
  vi.mocked(refresh).mockReset();
  vi.mocked(visitorId).mockReset().mockResolvedValue('ana');
  await query('DELETE FROM memories');
  await query('DELETE FROM memory_resets');
  for (const visitor of ['ana', 'ben']) {
    await remember(visitor, [
      { kind: 'preference', text: 'One.' },
      { kind: 'case', text: 'Two.' },
    ]);
  }
});

describe('forgetMemory', () => {
  it('forgets the memory and refreshes the page', async () => {
    const memories = await listMemories('ana');
    await forgetMemory(memories.find(({ text }) => text === 'One.')!.id);

    expect(await texts('ana')).toEqual(['Two.']);
    expect(await texts('ben')).toEqual(['One.', 'Two.']);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does not forget someone else's memory", async () => {
    const [{ id }] = await listMemories('ben');
    await forgetMemory(id);
    expect(await texts('ben')).toEqual(['One.', 'Two.']);
  });

  it('refuses an ID that is not a UUID', async () => {
    await expect(forgetMemory('One.')).rejects.toThrow();
    expect(await texts('ana')).toEqual(['One.', 'Two.']);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('forgetEverything', () => {
  it('forgets only what belongs to the visitor', async () => {
    await forgetEverything();
    expect(await texts('ana')).toEqual([]);
    expect(await texts('ben')).toEqual(['One.', 'Two.']);
    expect(refresh).toHaveBeenCalledOnce();
  });
});

it('does nothing for a caller without an ID', async () => {
  const [{ id }] = await listMemories('ana');
  vi.mocked(visitorId).mockResolvedValue(undefined);
  await forgetMemory(id);
  await forgetEverything();
  expect(await texts('ana')).toEqual(['One.', 'Two.']);
});
