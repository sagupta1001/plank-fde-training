import { describe, expect, it, vi } from 'vitest';
import type { Provider, StreamEvents } from './providers';
import { Session } from './session';

/** Replies in two pieces, and uses 1,000 tokens in and 100 out each time. */
function fakeProvider(name: string, models: Provider['models']) {
  const stream = vi.fn<Provider['stream']>(async (_completion, events) => {
    events.text(`Hello `);
    events.text(`from ${name}`);
    events.usage({ inputTokens: 1_000, outputTokens: 100 });
    return { truncated: false };
  });
  return { name, models, small: models[0], large: models[0], stream };
}

const cheap = () =>
  fakeProvider('cheap', [
    { id: 'cheap-1', price: { input: 1, output: 10 } },
    { id: 'cheap-2', price: { input: 2, output: 20 } },
  ]);
const costly = () =>
  fakeProvider('costly', [
    { id: 'costly-1', price: { input: 10, output: 50 } },
  ]);

const newSession = (provider: Provider, model?: string) =>
  new Session({
    provider,
    model,
    system: 'Be brief.',
    settings: { maxTokens: 500, effort: 'low' },
  });

const ignore: StreamEvents = {
  text: () => {},
  tool: () => {},
  usage: () => {},
};

describe('send', () => {
  it('streams the reply, and sends the prompt and settings', async () => {
    const provider = cheap();
    const pieces: string[] = [];
    await newSession(provider).send('Hi', {
      ...ignore,
      text: (delta) => pieces.push(delta),
    });

    expect(pieces).toEqual(['Hello ', 'from cheap']);
    expect(provider.stream.mock.calls[0][0]).toEqual({
      model: 'cheap-1',
      system: 'Be brief.',
      messages: [{ role: 'user', content: 'Hi' }],
      maxTokens: 500,
      effort: 'low',
    });
  });

  it('shows the next turn the whole conversation', async () => {
    const provider = cheap();
    const session = newSession(provider);
    await session.send('One', ignore);
    await session.send('Two', ignore);

    expect(provider.stream.mock.calls[1][0].messages).toEqual([
      { role: 'user', content: 'One' },
      { role: 'assistant', content: 'Hello from cheap' },
      { role: 'user', content: 'Two' },
    ]);
    expect(session.messages).toHaveLength(4);
  });

  it('keeps nothing from a turn that fails partway', async () => {
    const provider = cheap();
    const session = newSession(provider);
    await session.send('One', ignore);
    const before = [...session.messages];

    provider.stream.mockImplementationOnce(async (_completion, events) => {
      events.text('Hel');
      throw new Error('Overloaded');
    });
    await expect(session.send('Two', ignore)).rejects.toThrow('Overloaded');
    expect(session.messages).toEqual(before);
    expect(session.calls).toHaveLength(1);

    await session.send('Three', ignore);
    expect(provider.stream.mock.calls[2][0].messages).toEqual([
      ...before,
      { role: 'user', content: 'Three' },
    ]);
  });

  it('marks a reply that was cut off, for the user and the model', async () => {
    const provider = cheap();
    provider.stream.mockImplementationOnce(async (_completion, events) => {
      events.text('I will save that.');
      return { truncated: true };
    });
    const session = newSession(provider);
    expect(await session.send('Save it', ignore)).toEqual({ truncated: true });
    expect(session.messages[1]).toEqual({
      role: 'assistant',
      content: expect.stringMatching(/^I will save that\.\n\n\[.*cut off/),
    });
  });

  it('counts the rounds before a failure', async () => {
    const provider = cheap();
    provider.stream.mockImplementationOnce(async (_completion, events) => {
      events.usage({ inputTokens: 1_000, outputTokens: 0 });
      events.usage({ inputTokens: 2_000, outputTokens: 0 });
      throw new Error('Overloaded');
    });
    const session = newSession(provider);
    await expect(session.send('Hi', ignore)).rejects.toThrow('Overloaded');
    expect(session.cost()).toMatchObject({
      inputTokens: 3_000,
      dollars: 0.003,
    });
  });

  describe('with a tool call', () => {
    const call = {
      name: 'save_note',
      input: {},
      result: 'Saved',
      failed: false,
    };
    const question = { role: 'user', content: 'Note this' };

    it('shows the next turn the call, between the text around it', async () => {
      const provider = cheap();
      provider.stream.mockImplementationOnce(async (_completion, events) => {
        events.text('Let me ');
        events.text('save it.');
        events.tool(call);
        events.tool(call);
        events.text('Done.');
        return { truncated: false };
      });
      const session = newSession(provider);
      const tool = vi.fn();
      await session.send('Note this', { ...ignore, tool });
      await session.send('Thanks', ignore);

      expect(tool.mock.calls).toEqual([[call], [call]]);
      expect(provider.stream.mock.calls[1][0].messages).toEqual([
        question,
        { role: 'assistant', content: 'Let me save it.' },
        { role: 'tool', call },
        { role: 'tool', call },
        { role: 'assistant', content: 'Done.' },
        { role: 'user', content: 'Thanks' },
      ]);
    });

    it('keeps the call when the turn then fails', async () => {
      const provider = cheap();
      provider.stream.mockImplementationOnce(async (_completion, events) => {
        events.tool(call);
        events.text('Do');
        throw new Error('Overloaded');
      });
      const session = newSession(provider);
      await expect(session.send('Note this', ignore)).rejects.toThrow(
        'Overloaded'
      );
      expect(session.messages).toEqual([question, { role: 'tool', call }]);
    });

    it('keeps the call when no text follows it', async () => {
      const provider = cheap();
      provider.stream.mockImplementationOnce(async (_completion, events) => {
        events.tool(call);
        events.usage({ inputTokens: 5, outputTokens: 7 });
        return { truncated: false };
      });
      const session = newSession(provider);
      await expect(session.send('Note this', ignore)).rejects.toThrow('empty');
      expect(session.messages).toEqual([question, { role: 'tool', call }]);
      expect(session.cost()).toMatchObject({ inputTokens: 5 });
    });
  });

  it('counts an empty reply, but keeps it out of the history', async () => {
    const provider = cheap();
    provider.stream.mockImplementationOnce(async (_completion, events) => {
      events.usage({ inputTokens: 5, outputTokens: 7 });
      return { truncated: true };
    });
    const session = newSession(provider);

    await expect(session.send('Hi', ignore)).rejects.toThrow('empty');
    expect(session.messages).toEqual([]);
    expect(session.cost()).toMatchObject({ inputTokens: 5, outputTokens: 7 });
  });
});

describe('use', () => {
  it('moves the conversation to another provider', async () => {
    const [first, second] = [cheap(), costly()];
    const session = newSession(first);
    await session.send('One', ignore);
    session.use(second);
    await session.send('Two', ignore);

    expect(first.stream).toHaveBeenCalledTimes(1);
    const [completion] = second.stream.mock.calls[0];
    expect(completion.model).toBe('costly-1');
    expect(completion.messages).toEqual([
      { role: 'user', content: 'One' },
      { role: 'assistant', content: 'Hello from cheap' },
      { role: 'user', content: 'Two' },
    ]);
  });
});

describe('cost', () => {
  it('is zero before the first turn', () => {
    expect(newSession(cheap()).cost()).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      dollars: 0,
      unpriced: [],
    });
  });

  it('prices each turn by the model that answered it', async () => {
    const provider = cheap();
    const session = newSession(provider);
    await session.send('One', ignore); // $0.001 + $0.001
    session.use(provider, 'cheap-2');
    await session.send('Two', ignore); // $0.002 + $0.002
    session.use(costly());
    await session.send('Three', ignore); // $0.010 + $0.005

    const cost = session.cost();
    expect(cost).toMatchObject({ inputTokens: 3_000, outputTokens: 300 });
    expect(cost.dollars).toBeCloseTo(0.021, 10);
    expect(cost.unpriced).toEqual([]);
  });

  it('counts calls made outside the conversation', async () => {
    const session = newSession(cheap());
    await session.send('One', ignore); // $0.001 + $0.001
    session.record(
      { id: 'other', price: { input: 3, output: 30 } },
      { inputTokens: 1_000, outputTokens: 100 }
    ); // $0.003 + $0.003

    expect(session.cost()).toMatchObject({ inputTokens: 2_000 });
    expect(session.cost().dollars).toBeCloseTo(0.008, 10);
    expect(session.messages).toHaveLength(2);
  });

  it('names an unlisted model once instead of guessing its price', async () => {
    const provider = cheap();
    const session = newSession(provider);
    await session.send('One', ignore);
    session.use(provider, 'brand-new');
    await session.send('Two', ignore);
    await session.send('Three', ignore);

    const cost = session.cost();
    expect(provider.stream.mock.calls[1][0].model).toBe('brand-new');
    expect(cost).toMatchObject({ inputTokens: 3_000, unpriced: ['brand-new'] });
    expect(cost.dollars).toBeCloseTo(0.002, 10);
  });
});
