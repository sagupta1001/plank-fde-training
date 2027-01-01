// @vitest-environment node
import type { UIMessage } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import { compact, fitContext, sizeOf, summarize, summaryNote } from './context';

let count = 0;
const message = (
  role: UIMessage['role'],
  ...parts: UIMessage['parts']
): UIMessage => ({ id: `m${(count += 1)}`, role, parts });
const user = (text: string) => message('user', { type: 'text', text });
const reply = (text: string) => message('assistant', { type: 'text', text });
const pageRead = (output: string) =>
  message('assistant', {
    type: 'tool-read_url',
    toolCallId: 'call-1',
    state: 'output-available',
    input: { url: 'https://example.com/prices' },
    output,
  });

/** About 100 tokens of text. */
const long = (label: string) => `${label} ${'x'.repeat(200)}`;

function modelSaying(text: string) {
  return new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: 'text', text }],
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
}

/** What the model was asked to summarize. */
function promptOf(model: MockLanguageModelV4): string {
  const [, { content }] = model.doGenerateCalls[0].prompt;
  const [part] = content as { type: 'text'; text: string }[];
  return part.text;
}

describe('sizeOf', () => {
  it('counts the input and the result of a tool', () => {
    expect(sizeOf(user('x'.repeat(4_000)))).toBeGreaterThanOrEqual(1_600);
    expect(sizeOf(pageRead('x'.repeat(4_000))) - sizeOf(pageRead(''))).toBe(
      1_600
    );
    const search = (query: string) =>
      message('assistant', {
        type: 'tool-web_search',
        toolCallId: '1',
        state: 'input-available',
        input: { query },
      });
    expect(sizeOf(search('x'.repeat(4_000))) - sizeOf(search(''))).toBe(1_600);
  });
});

describe('fitContext', () => {
  it('returns a history within the budget untouched', () => {
    const messages = [user('Hi'), reply('Hello'), user('Bye')];
    const { kept, dropped } = fitContext(messages);
    expect(kept).toBe(messages);
    expect(dropped).toEqual([]);
  });

  it('keeps the first message and the recent ones that fit', () => {
    const messages = [
      user(long('first')),
      reply(long('a')),
      user(long('b')),
      reply(long('c')),
      user(long('d')),
      reply(long('e')),
      user(long('latest')),
    ];
    const [first, a, b, c, d, e, latest] = messages;
    const budget = [first, d, e, latest].reduce((n, m) => n + sizeOf(m), 0);
    expect(fitContext(messages, budget)).toEqual({
      kept: [first, d, e, latest],
      dropped: [a, b, c],
    });
    // One less, and the turn of d and e goes as a whole.
    expect(fitContext(messages, budget - 1)).toEqual({
      kept: [first, latest],
      dropped: [a, b, c, d, e],
    });
  });

  it('keeps the first and the latest even when they do not fit', () => {
    const messages = [user(long('first')), reply('a'), user(long('latest'))];
    expect(fitContext(messages, 10).kept).toEqual([messages[0], messages[2]]);
  });

  it('cuts a large tool result before it drops the reply', () => {
    const page = pageRead('x'.repeat(100_000));
    const withAnswer = {
      ...page,
      parts: [...page.parts, { type: 'text' as const, text: 'The answer.' }],
    };
    const messages = [user('Hi'), user('Read it'), withAnswer, user('Shorter')];
    const { kept, dropped } = fitContext(messages);
    expect(dropped).toEqual([]);
    expect(kept).toHaveLength(4);
    expect(sizeOf(kept[2])).toBeLessThan(500);
    expect(JSON.stringify(kept[2])).toContain('The answer.');
    expect(JSON.stringify(kept[2])).toContain('The full result was longer');
  });

  it('keeps the question that a retried reply belongs to', () => {
    const question = user('The question');
    const partial = pageRead('x'.repeat(100_000));
    const messages = [user('Hi'), reply('Hello'), question, partial];
    expect(fitContext(messages).kept).toEqual([messages[0], question, partial]);
  });

  it('leaves room for replies about a long first message', () => {
    const messages = [
      user(`Document ${'x'.repeat(100_000)}`),
      reply(long('points')),
      user('Rewrite the third point'),
    ];
    expect(fitContext(messages)).toEqual({ kept: messages, dropped: [] });
  });
});

describe('summarize', () => {
  it('shows the model each tool result, cut to 500 characters', async () => {
    const model = modelSaying(' A summary. ');
    const page = pageRead(`The price is 42 euros. ${'x'.repeat(1_000)}END`);
    expect(await summarize(model, [user('Price?'), page])).toBe('A summary.');

    const prompt = promptOf(model);
    expect(prompt).toContain('Person: Price?');
    expect(prompt).toContain('https://example.com/prices');
    expect(prompt).toContain('The price is 42 euros.');
    expect(prompt).not.toContain('END');
    expect(prompt).toContain('The full result was longer');
    expect(prompt.length).toBeLessThan(800);
  });

  it('keeps the newest part of a long transcript, and says so', async () => {
    const model = modelSaying('A summary.');
    await summarize(model, [
      user(`OLDEST ${'x'.repeat(100_000)}`),
      user('NEWEST'),
    ]);
    const prompt = promptOf(model);
    expect(prompt).toMatch(/^\[Earlier messages were omitted here\.\]/);
    expect(prompt).not.toContain('OLDEST');
    expect(prompt).toContain('NEWEST');
    expect(prompt.length).toBeLessThan(60_100);
  });
});

describe('compact', () => {
  const messages = [
    user(long('first')),
    reply(long('middle')),
    user(long('latest')),
  ];

  it('does not call the model within the budget', async () => {
    const model = modelSaying('A summary.');
    expect(await compact(model, messages)).toEqual({ kept: messages });
    expect(model.doGenerateCalls).toHaveLength(0);
  });

  it('summarizes only what was dropped', async () => {
    const model = modelSaying('A summary.');
    expect(await compact(model, messages, { budget: 250 })).toEqual({
      kept: [messages[0], messages[2]],
      summary: 'A summary.',
    });
    expect(promptOf(model)).toContain('middle');
    expect(promptOf(model)).not.toMatch(/first|latest/);
  });

  it('passes Stop on to the summary', async () => {
    const model = modelSaying('A summary.');
    await compact(model, messages, {
      budget: 250,
      signal: AbortSignal.abort(),
    });
    expect(model.doGenerateCalls[0].abortSignal?.aborted).toBe(true);
  });

  it('says that messages are missing when the summary fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { kept, summary } = await compact(modelSaying(''), messages, {
      budget: 250,
    });
    expect(kept).toEqual([messages[0], messages[2]]);
    expect(summary).toContain('could not be summarized');
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

describe('summaryNote', () => {
  it('is empty without a summary', () => {
    expect(summaryNote()).toBe('');
  });

  it('introduces the summary', () => {
    expect(summaryNote('They chose blue.')).toMatch(
      /^Earlier in this conversation: They chose blue\./
    );
  });
});
