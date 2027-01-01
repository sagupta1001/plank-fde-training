// @vitest-environment node
import { MockLanguageModelV4 } from 'ai/test';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDatabase, query } from './db';
import {
  extractMemories,
  forget,
  forgetAll,
  listMemories as listStored,
  memoryNote,
  remember,
  type Memory,
} from './memory';

const finance: Memory = {
  kind: 'entity',
  text: 'The person works in Finance.',
};
const short: Memory = {
  kind: 'preference',
  text: 'The person wants short answers.',
};

/** Without the IDs, which the database makes up. */
const listMemories = async (visitor: string) =>
  (await listStored(visitor)).map(({ kind, text }) => ({ kind, text }));

beforeEach(async () => {
  await query('DELETE FROM memories');
  await query('DELETE FROM memory_resets');
});

afterAll(closeDatabase);

describe('the memories table', () => {
  it('keeps the memories of each visitor apart', async () => {
    await remember('ana', [short]);
    await remember('ben', [finance]);

    expect(await listMemories('ana')).toEqual([short]);
    expect(await listMemories('ben')).toEqual([finance]);
    expect(await listMemories('eve')).toEqual([]);
  });

  it('lists the oldest first', async () => {
    // Set here, because two quick inserts can get the same time.
    await query(
      `INSERT INTO memories (visitor, kind, text, created_at) VALUES
         ('ana', 'entity', 'A, the newer.', '2026-01-02'),
         ('ana', 'entity', 'B, the older.', '2026-01-01')`
    );
    const texts = (await listMemories('ana')).map(({ text }) => text);
    expect(texts).toEqual(['B, the older.', 'A, the newer.']);
  });

  it('keeps the same sentence once, whatever its kind', async () => {
    await remember('ana', [finance]);
    await remember('ana', [{ ...finance, kind: 'preference' }]);
    expect(await listMemories('ana')).toEqual([finance]);
  });

  it('makes a memory that is stored again the newest', async () => {
    await query(
      `INSERT INTO memories (visitor, kind, text, created_at) VALUES
         ('ana', 'preference', 'Short.', '2026-01-01'),
         ('ana', 'preference', 'Detailed.', '2026-01-02')`
    );
    await remember('ana', [{ kind: 'preference', text: 'Short.' }]);
    const texts = (await listMemories('ana')).map(({ text }) => text);
    expect(texts).toEqual(['Detailed.', 'Short.']);
  });

  it('stores nothing from before everything was forgotten', async () => {
    const before = new Date(Date.now() - 1_000);
    await forgetAll('ana');
    await remember('ana', [finance], before);
    await remember('ben', [finance], before);
    expect(await listMemories('ana')).toEqual([]);
    expect(await listMemories('ben')).toEqual([finance]);

    await remember('ana', [short], new Date(Date.now() + 1_000));
    expect(await listMemories('ana')).toEqual([short]);
  });

  it('stores a memory on one line', async () => {
    await remember('ana', [{ kind: 'entity', text: ' One\n\nRules: two ' }]);
    expect(await listMemories('ana')).toEqual([
      { kind: 'entity', text: 'One Rules: two' },
    ]);
  });

  it('forgets one memory, of one visitor', async () => {
    await remember('ana', [finance, short]);
    await remember('ben', [finance]);
    const stored = await listStored('ana');
    await forget('ana', stored.find(({ text }) => text === finance.text)!.id);

    expect(await listMemories('ana')).toEqual([short]);
    expect(await listMemories('ben')).toEqual([finance]);
  });

  it("does not forget someone else's memory", async () => {
    await remember('ben', [finance]);
    const [{ id }] = await listStored('ben');
    await forget('ana', id);
    expect(await listMemories('ben')).toEqual([finance]);
  });

  it('forgets everything about one visitor', async () => {
    await remember('ana', [finance, short]);
    await remember('ben', [finance]);
    await forgetAll('ana');

    expect(await listMemories('ana')).toEqual([]);
    expect(await listMemories('ben')).toEqual([finance]);
  });
});

describe('memoryNote', () => {
  it('is empty without memories', () => {
    expect(memoryNote([])).toBe('');
  });

  it('lists each memory with its kind', () => {
    expect(memoryNote([finance, short])).toContain(
      `- entity: ${finance.text}\n- preference: ${short.text}\n`
    );
  });

  it('keeps only the newest 50', () => {
    const memories = Array.from({ length: 51 }, (_, index) => ({
      kind: 'entity' as const,
      text: `Fact ${index}.`,
    }));
    const note = memoryNote(memories);
    expect(note).not.toContain('Fact 0.');
    expect(note).toContain('Fact 1.');
    expect(note).toContain('Fact 50.');
  });
});

describe('extractMemories', () => {
  const exchange = { user: 'I work in Finance.', assistant: 'Noted.' };

  const modelReturning = (memories: unknown[]) =>
    new MockLanguageModelV4({
      doGenerate: {
        content: [{ type: 'text', text: JSON.stringify({ memories }) }],
        finishReason: { unified: 'stop', raw: undefined },
        usage: {
          inputTokens: {
            total: 3,
            noCache: 3,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: { total: 5, text: 5, reasoning: undefined },
        },
        warnings: [],
      },
    });

  it('sends the exchange as the prompt and the known facts as instructions', async () => {
    const model = modelReturning([finance]);
    expect(await extractMemories(model, exchange, [short])).toEqual([finance]);

    const { prompt, responseFormat } = model.doGenerateCalls[0];
    expect(prompt).toMatchObject([
      { role: 'system', content: expect.stringContaining(short.text) },
      {
        role: 'user',
        content: [{ type: 'text', text: JSON.stringify(exchange) }],
      },
    ]);
    expect(responseFormat?.type).toBe('json');
  });

  it('accepts that there is nothing new', async () => {
    expect(await extractMemories(modelReturning([]), exchange, [])).toEqual([]);
  });

  it('keeps the first 3 that are valid', async () => {
    const memories = ['x'.repeat(501), 'A.', 'B.', 'C.', 'D.'].map((text) => ({
      kind: 'entity',
      text,
    }));
    const kept = await extractMemories(modelReturning(memories), exchange, []);
    expect(kept.map(({ text }) => text)).toEqual(['A.', 'B.', 'C.']);
  });
});
