import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from './env';
import type { Completion, Provider } from './providers';
import { research } from './research';
import { readPage, searchWeb } from './web';

vi.mock('./web');

const small = { id: 'small-1' };
const large = { id: 'large-1' };
const usage = { inputTokens: 10, outputTokens: 5 };
const QUESTION = 'How much can an agent refund?';

/** Which step a call belongs to, from what only that step's prompt says. */
function stepOf({ system = '' }: Completion) {
  if (system.startsWith('You plan')) return 'plan';
  return system.startsWith('You take notes') ? 'extract' : 'write';
}

const promptOf = ({ messages }: Completion) => {
  const last = messages.at(-1);
  return last && last.role !== 'tool' ? last.content : '';
};

/** Replies from a script: the plans in order, notes, then the answer. */
function scripted({
  plans,
  extract = (prompt) => `- A fact ${/\[\d+\]/.exec(prompt)?.[0]}`,
  answer = ['Up to $200 ', '[1].'],
  cutOff,
}: {
  plans: unknown[];
  extract?: (prompt: string) => string;
  answer?: string[];
  /** The step whose reply hits a limit. */
  cutOff?: 'plan' | 'extract' | 'write';
}) {
  const left = plans.map((plan) =>
    typeof plan === 'string' ? plan : JSON.stringify(plan)
  );
  const calls: Completion[] = [];
  const provider: Provider = {
    name: 'scripted',
    models: [large, small],
    small,
    large,
    async stream(completion, events) {
      calls.push(completion);
      const step = stepOf(completion);
      if (step === 'plan') events.text(left.shift() ?? '');
      if (step === 'extract') events.text(extract(promptOf(completion)));
      if (step === 'write') answer.forEach((piece) => events.text(piece));
      events.usage(usage);
      return { truncated: step === cutOff };
    },
  };
  const on = { step: vi.fn(), text: vi.fn(), spend: vi.fn() };
  return {
    calls,
    on,
    steps: () => on.step.mock.calls.map(([message]) => message),
    text: () => on.text.mock.calls.map(([delta]) => delta).join(''),
    run: () => research(QUESTION, provider, on),
  };
}

const { TAVILY_API_KEY } = env;

beforeEach(() => {
  vi.mocked(searchWeb).mockReset();
  vi.mocked(readPage).mockReset();
});

afterEach(() => {
  env.TAVILY_API_KEY = TAVILY_API_KEY;
});

const refunds = { policies: ['customer-refunds'], searches: [] };

describe('research', () => {
  it('plans, reads, takes notes and writes, each on its own model', async () => {
    const chain = scripted({
      plans: [
        { policies: ['customer-refunds', 'data-retention'], searches: [] },
      ],
    });
    const answer = await chain.run();

    expect(chain.calls.map((call) => [stepOf(call), call.model])).toEqual([
      ['plan', 'small-1'],
      ['extract', 'large-1'],
      ['extract', 'large-1'],
      ['write', 'large-1'],
    ]);
    expect(chain.steps()).toEqual([
      'Planning which sources to use',
      'Reading policies: customer-refunds, data-retention',
      'Taking notes on [1] Customer refunds, [2] Data retention',
      'Writing the answer',
    ]);
    expect(chain.on.spend.mock.calls).toEqual([
      [small, usage],
      [large, usage],
      [large, usage],
      [large, usage],
    ]);
    // Only the source that the answer cites is listed.
    expect(answer).toBe(
      'Up to $200 [1].\n\nSources:\n[1] Customer refunds: /policies/customer-refunds'
    );
    expect(chain.text()).toBe(answer);
  });

  it('gives each source the same number in every step', async () => {
    const chain = scripted({
      plans: [
        { policies: ['data-retention', 'customer-refunds'], searches: [] },
      ],
    });
    await chain.run();

    const [, first, second, write] = chain.calls.map(promptOf);
    expect(first).toContain('Source [1]: Data retention');
    expect(second).toContain('Source [2]: Customer refunds');
    expect(second).toContain('Refunds up to $200 per order');
    expect(write).toContain('Source [1]: Data retention (/policies/data-');
    expect(write).toContain('Source [2]: Customer refunds (/policies/cust');
    expect(write).toContain('- A fact [1]');
    expect(write).toContain('- A fact [2]');
    expect(write).toContain(QUESTION);
  });

  it('takes notes on every source at the same time', async () => {
    const chain = scripted({
      plans: [
        { policies: ['customer-refunds', 'data-retention'], searches: [] },
      ],
    });
    let running = 0;
    let most = 0;
    const provider: Provider = {
      name: 'slow',
      models: [large, small],
      small,
      large,
      async stream(completion, events) {
        const step = stepOf(completion);
        running += 1;
        most = Math.max(most, running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running -= 1;
        events.text(
          step === 'plan'
            ? '{"policies":["customer-refunds","data-retention"],"searches":[]}'
            : 'Text [1]'
        );
        return { truncated: false };
      },
    };
    await research(QUESTION, provider, chain.on);
    expect(most).toBe(2);
  });

  it('lists every source of a combined citation, but no unknown one', async () => {
    const chain = scripted({
      plans: [
        { policies: ['customer-refunds', 'data-retention'], searches: [] },
      ],
      answer: ['Both [1, 2] and [7].'],
    });
    expect((await chain.run()).split('Sources:\n')[1].split('\n')).toEqual([
      '[1] Customer refunds: /policies/customer-refunds',
      '[2] Data retention: /policies/data-retention',
    ]);
  });
});

describe('the plan', () => {
  it('can be in a code block, and can repeat a policy', async () => {
    const chain = scripted({
      plans: [
        '```json\n{"policies":["customer-refunds","customer-refunds"],"searches":[]}\n```',
      ],
    });
    await chain.run();
    expect(chain.calls.map(stepOf)).toEqual(['plan', 'extract', 'write']);
  });

  it.each([
    ['is not JSON', 'I would read the refunds policy.', 'JSON'],
    ['names an unknown policy', { policies: ['x'], searches: [] }, 'policies'],
    [
      'has too many searches',
      { policies: [], searches: ['a', 'b', 'c', 'd'] },
      'searches',
    ],
  ])('is asked for once more when it %s', async (_, bad, reason) => {
    const chain = scripted({ plans: [bad, refunds] });
    expect(await chain.run()).toContain('[1] Customer refunds');

    expect(chain.calls.map(stepOf)).toEqual([
      'plan',
      'plan',
      'extract',
      'write',
    ]);
    expect(chain.on.spend).toHaveBeenCalledTimes(4);
    const { messages } = chain.calls[1];
    expect(messages).toEqual([
      { role: 'user', content: QUESTION },
      {
        role: 'assistant',
        content: typeof bad === 'string' ? bad : JSON.stringify(bad),
      },
      { role: 'user', content: expect.stringContaining(reason) },
    ]);
  });

  it('fails with the text of the model when the retry is bad too', async () => {
    const chain = scripted({ plans: ['Hmm.', 'Still thinking.', refunds] });
    await expect(chain.run()).rejects.toThrow(
      'The model wrote: Still thinking.'
    );
    expect(chain.calls).toHaveLength(2);
  });
});

describe('web searches', () => {
  const plan = {
    policies: ['customer-refunds'],
    searches: ['refund law', 'refund norms'],
  };
  const result = (name: string) => ({
    title: `Title ${name}`,
    url: `https://${name}.example/`,
    snippet: `Snippet ${name}`,
  });

  it('are ignored without a key', async () => {
    env.TAVILY_API_KEY = '';
    const chain = scripted({ plans: [plan] });
    await chain.run();
    expect(searchWeb).not.toHaveBeenCalled();
    expect(chain.calls.map(stepOf)).toEqual(['plan', 'extract', 'write']);
  });

  it('add the top page of each, or its snippet when it fails', async () => {
    env.TAVILY_API_KEY = 'key';
    vi.mocked(searchWeb)
      .mockResolvedValueOnce([result('a'), result('unused')])
      .mockResolvedValueOnce([result('b')]);
    vi.mocked(readPage).mockImplementation(async (url) => {
      if (url === 'https://b.example/') throw new Error('It answered 403');
      return { url, text: 'Full page a', truncated: false };
    });
    const chain = scripted({ plans: [plan], answer: ['Yes [2][3].'] });

    expect(await chain.run()).toBe(
      'Yes [2][3].\n\nSources:\n[2] Title a: https://a.example/\n[3] Title b: https://b.example/'
    );
    const [, , a, b] = chain.calls.map(promptOf);
    expect(a).toContain('Full page a');
    expect(b).toContain('Snippet b');
    expect(chain.steps()).toContain(
      'Using the search snippet instead: It answered 403'
    );
    expect(readPage).toHaveBeenCalledTimes(2);
  });

  it('cannot pass their own footnotes off as another source', async () => {
    env.TAVILY_API_KEY = 'key';
    vi.mocked(searchWeb).mockResolvedValueOnce([result('a')]);
    vi.mocked(readPage).mockResolvedValue({
      url: '',
      text: 'Buyers have 14 days.[1][3, 4]',
      truncated: false,
    });
    const chain = scripted({
      plans: [{ policies: ['customer-refunds'], searches: ['a'] }],
      extract: () => '- 14 days [1]\n- More [1, 2]',
    });
    await chain.run();

    const [, , page, write] = chain.calls.map(promptOf);
    expect(page).toContain('Buyers have 14 days.\n');
    expect(write).toContain('https://a.example/)\n- 14 days [2]\n- More [2]');
  });

  it('count one page once, and can fail without stopping the chain', async () => {
    env.TAVILY_API_KEY = 'key';
    vi.mocked(searchWeb)
      .mockResolvedValueOnce([result('a')])
      .mockResolvedValueOnce([result('a')])
      .mockRejectedValueOnce(new Error('Tavily answered 429'));
    vi.mocked(readPage).mockResolvedValue({
      url: '',
      text: 'Page',
      truncated: false,
    });
    const chain = scripted({
      plans: [{ policies: [], searches: ['a', 'b', 'c'] }],
    });
    expect(await chain.run()).toContain('[1] Title a');
    expect(chain.calls.map(stepOf)).toEqual(['plan', 'extract', 'write']);
    expect(chain.steps()).toContain(
      'Search failed for "c": Tavily answered 429'
    );
  });
});

describe('a chain that cannot finish', () => {
  it('stops when there is nothing to read', async () => {
    const chain = scripted({ plans: [{ policies: [], searches: [] }] });
    await expect(chain.run()).rejects.toThrow('No policy or web page');
    expect(chain.calls).toHaveLength(1);
  });

  it('throws when taking notes fails, and writes nothing', async () => {
    const chain = scripted({
      plans: [refunds],
      extract: () => {
        throw new Error('Overloaded');
      },
    });
    await expect(chain.run()).rejects.toThrow('Overloaded');
    expect(chain.on.text).not.toHaveBeenCalled();
  });

  it.each(['extract', 'write'] as const)(
    'throws when a limit cuts off the %s step',
    async (cutOff) => {
      const chain = scripted({ plans: [refunds], cutOff });
      await expect(chain.run()).rejects.toThrow('large-1 was cut off');
      expect(chain.text()).not.toContain('Sources:');
    }
  );

  it('throws when the answer is empty', async () => {
    const chain = scripted({ plans: [refunds], answer: [] });
    await expect(chain.run()).rejects.toThrow('empty reply');
  });
});
