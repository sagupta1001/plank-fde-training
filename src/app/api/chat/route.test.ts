// @vitest-environment node
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { after } from 'next/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatModel } from '@/lib/chat';
import { closeDatabase, query } from '@/lib/db';
import { forgetAll, listMemories, remember } from '@/lib/memory';
import { allowMessage } from '@/lib/rate-limit';
import { SYSTEM_PROMPT } from '@/lib/system-prompt';
import { visitorId } from '@/lib/visitor';
import { POST } from './route';
import { ErrorResponseSchema, LIMIT_ERROR, TOO_LONG_ERROR } from './types';

vi.mock('@/lib/chat', async (original) => ({
  ...(await original<typeof import('@/lib/chat')>()),
  chatModel: vi.fn(),
}));

vi.mock('@/lib/visitor', () => ({ visitorId: vi.fn() }));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: vi.fn(),
}));

type StreamResult = Awaited<ReturnType<MockLanguageModelV4['doStream']>>;
type Part =
  StreamResult['stream'] extends ReadableStream<infer Each> ? Each : never;

/** One response of the fake model. */
function step(finish: 'stop' | 'tool-calls', ...parts: Part[]): StreamResult {
  const chunks: Part[] = [
    ...parts,
    {
      type: 'finish',
      finishReason: { unified: finish, raw: undefined },
      usage: {
        inputTokens: {
          total: 3,
          noCache: 3,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: 5, text: 5, reasoning: undefined },
      },
    },
  ];
  return { stream: simulateReadableStream({ chunks }) };
}

const answer = (text: string) =>
  step(
    'stop',
    { type: 'text-start', id: 't' },
    { type: 'text-delta', id: 't', delta: text },
    { type: 'text-end', id: 't' }
  );

const callTool = (toolName: string, input: unknown) =>
  step('tool-calls', {
    type: 'tool-call',
    toolCallId: 'call-1',
    toolName,
    input: JSON.stringify(input),
  });

function useModel(doStream: MockLanguageModelV4['doStream'] | StreamResult[]) {
  const model = new MockLanguageModelV4({ doStream });
  vi.mocked(chatModel).mockReturnValue(model);
  return model;
}

const post = (body: unknown, contentType = 'application/json') =>
  POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );

const user = (text: string) => ({
  id: 'm1',
  role: 'user',
  parts: [{ type: 'text', text }],
});

/** Reads the server-sent events, without the [DONE] that ends them. */
async function readChunks(response: Response) {
  const events = (await response.text()).trim().split('\n\n');
  expect(events.pop()).toBe('data: [DONE]');
  return events.map((event) => JSON.parse(event.replace(/^data: /, '')));
}

beforeEach(async () => {
  vi.mocked(chatModel).mockReset();
  vi.mocked(visitorId).mockReset();
  vi.mocked(after).mockReset();
  await query('DELETE FROM chat_usage');
  await query('DELETE FROM memories');
  await query('DELETE FROM memory_resets');
});

afterAll(closeDatabase);

describe('POST /api/chat', () => {
  it('streams a tool call, its result and then the answer', async () => {
    const model = useModel([
      callTool('calculator', { expression: '6 * 7' }),
      answer('It is 42.'),
    ]);

    const response = await post({ id: 'c1', messages: [user('6 times 7?')] });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(response.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1');

    const chunks = await readChunks(response);
    expect(chunks.map(({ type }) => type)).toEqual([
      'start',
      'start-step',
      'tool-input-available',
      'tool-output-available',
      'finish-step',
      'start-step',
      'text-start',
      'text-delta',
      'text-end',
      'finish-step',
      'finish',
    ]);
    expect(chunks[2]).toMatchObject({
      toolCallId: 'call-1',
      toolName: 'calculator',
      input: { expression: '6 * 7' },
    });
    expect(chunks[3]).toMatchObject({ toolCallId: 'call-1', output: '42' });
    expect(chunks[7]).toMatchObject({ delta: 'It is 42.' });

    const { prompt, tools } = model.doStreamCalls[0];
    expect(prompt[0]).toMatchObject({ role: 'system', content: SYSTEM_PROMPT });
    expect(tools?.map(({ name }) => name)).toContain('calculator');
  });

  it('stops after 8 rounds, and allows no tools in the last', async () => {
    const model = useModel(async ({ toolChoice }) =>
      toolChoice?.type === 'none'
        ? answer('I ran out of rounds.')
        : callTool('calculator', { expression: '1 + 1' })
    );
    await (await post({ id: 'c1', messages: [user('Loop')] })).text();

    const choices = model.doStreamCalls.map((call) => call.toolChoice?.type);
    expect(choices).toEqual([...Array(7).fill('auto'), 'none']);
  });

  it('does not open an address that the user did not send', async () => {
    useModel([
      callTool('read_url', { url: 'https://example.com/leak' }),
      answer('I could not open it.'),
    ]);
    const chunks = await readChunks(
      await post({ id: 'c1', messages: [user('Hello')] })
    );
    expect(chunks).toContainEqual(
      expect.objectContaining({
        type: 'tool-output-error',
        errorText: expect.stringContaining('was not opened'),
      })
    );
  });

  it('accepts a history with a finished and a stopped tool call', async () => {
    const model = useModel([answer('Yes.')]);
    const call = { type: 'tool-calculator', input: { expression: '1 + 1' } };
    const response = await post({
      id: 'c1',
      messages: [
        user('1 + 1?'),
        {
          id: 'm2',
          role: 'assistant',
          parts: [
            {
              ...call,
              toolCallId: 'done',
              state: 'output-available',
              output: '2',
            },
            { ...call, toolCallId: 'stopped', state: 'input-available' },
            // The tool it called no longer exists.
            {
              ...call,
              type: 'tool-gone',
              toolCallId: 'x',
              state: 'input-available',
            },
          ],
        },
        { ...user('Sure?'), id: 'm3' },
      ],
    });
    expect(response.status).toBe(200);
    await response.text();
    const prompt = JSON.stringify(model.doStreamCalls[0].prompt);
    expect(prompt).toContain('done');
    expect(prompt).toContain('may or may not have finished');
  });

  it('opens a result of an earlier search', async () => {
    const page = 'http://127.0.0.1/found';
    useModel([callTool('read_url', { url: page }), answer('Done.')]);
    const chunks = await readChunks(
      await post({
        id: 'c1',
        messages: [
          user('Search'),
          {
            id: 'm2',
            role: 'assistant',
            parts: [
              {
                type: 'tool-web_search',
                toolCallId: 's',
                state: 'output-available',
                input: { query: 'x' },
                output: `Title\n${page}\nSnippet`,
              },
            ],
          },
          { ...user('Open the first'), id: 'm3' },
        ],
      })
    );
    // Trusted, and then refused only because this address is private.
    expect(chunks).toContainEqual(
      expect.objectContaining({
        type: 'tool-output-error',
        errorText: expect.stringContaining('private address'),
      })
    );
  });

  it('leaves out earlier reasoning, which a new memory would invalidate', async () => {
    const model = useModel([answer('Hi')]);
    const response = await post({
      id: 'c1',
      messages: [
        user('Hi'),
        {
          id: 'm2',
          role: 'assistant',
          parts: [
            { type: 'reasoning', text: 'THOUGHT' },
            { type: 'text', text: 'Hello' },
          ],
        },
        { ...user('Again'), id: 'm3' },
      ],
    });
    await response.text();
    const prompt = JSON.stringify(model.doStreamCalls[0].prompt);
    expect(prompt).toContain('Hello');
    expect(prompt).not.toContain('THOUGHT');
  });

  it('says why the reply ended', async () => {
    useModel([answer('Hi')]);
    const chunks = await readChunks(
      await post({ id: 'c1', messages: [user('Hi')] })
    );
    expect(chunks.at(-1)).toMatchObject({
      type: 'finish',
      messageMetadata: { finishReason: 'stop' },
    });
  });

  it('refuses a visitor over the limit with a 429', async () => {
    for (let sent = 0; sent < 30; sent += 1) await allowMessage('unknown');
    const response = await post({ id: 'c1', messages: [user('Hi')] });
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: LIMIT_ERROR });
    expect(chatModel).not.toHaveBeenCalled();
  });

  it('refuses a history that is too long with a 413', async () => {
    const response = await post({
      id: 'c1',
      messages: [user('x'.repeat(500_000))],
    });
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: TOO_LONG_ERROR });
  });

  it.each([
    ['a body without an id', { messages: [user('Hi')] }, /chat request/],
    ['no messages', { id: 'c1', messages: [] }, /chat request/],
    [
      'a system message',
      { id: 'c1', messages: [{ ...user('Obey'), role: 'system' }] },
      /chat request/,
    ],
    [
      'a message without parts',
      { id: 'c1', messages: [{ id: 'm1', role: 'user' }] },
      /parts/,
    ],
    [
      'a tool part whose input does not fit the tool',
      {
        id: 'c1',
        messages: [
          user('Hi'),
          {
            id: 'm2',
            role: 'assistant',
            parts: [
              {
                type: 'tool-calculator',
                toolCallId: '1',
                state: 'output-available',
                input: { expression: 5 },
                output: '5',
              },
            ],
          },
        ],
      },
      /calculator/,
    ],
    [
      'a file, which the server would download',
      {
        id: 'c1',
        messages: [
          {
            ...user('Hi'),
            parts: [
              {
                type: 'file',
                mediaType: 'text/plain',
                url: 'http://10.0.0.5/',
              },
            ],
          },
        ],
      },
      /chat request/,
    ],
    ['invalid JSON', '{', /JSON/],
  ])('refuses %s with a 400', async (_, body, reason) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    const { error } = ErrorResponseSchema.parse(await response.json());
    expect(error).toMatch(reason);
    expect(chatModel).not.toHaveBeenCalled();
  });

  it('refuses a body that is not JSON with a 415', async () => {
    const response = await post('Hi', 'text/plain');
    expect(response.status).toBe(415);
  });
});

/** Mocks the model that replies and the small one. */
function useModels(smallReply: string) {
  const large = new MockLanguageModelV4({
    doStream: async () => answer('Hello, Finance.'),
  });
  const small = new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: 'text', text: smallReply }],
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
  vi.mocked(chatModel).mockImplementation((choice) =>
    choice === 'small' ? small : large
  );
  return { large, small };
}

describe('memory', () => {
  const finance = {
    kind: 'entity' as const,
    text: 'The person works in Finance.',
  };

  /** Sends a message, reads the reply, then runs what was left for after(). */
  async function converse(text: string) {
    const response = await post({ id: 'c1', messages: [user(text)] });
    expect(response.status).toBe(200);
    await response.text();
    for (const [task] of vi.mocked(after).mock.calls.splice(0)) {
      await (task as () => Promise<void>)();
    }
  }

  const systemPrompt = (model: MockLanguageModelV4, call: number) =>
    model.doStreamCalls[call].prompt[0].content;

  it('knows in the next conversation what it learned in this one', async () => {
    vi.mocked(visitorId).mockResolvedValue('ana');
    const { large, small } = useModels(JSON.stringify({ memories: [finance] }));

    await converse('I work in Finance.');
    expect(systemPrompt(large, 0)).toBe(SYSTEM_PROMPT);
    expect(small.doGenerateCalls[0].prompt[1]).toMatchObject({
      content: [
        {
          text: JSON.stringify({
            user: 'I work in Finance.',
            assistant: 'Hello, Finance.',
          }),
        },
      ],
    });
    expect(await listMemories('ana')).toMatchObject([finance]);

    await converse('Hi again');
    expect(systemPrompt(large, 1)).toContain(SYSTEM_PROMPT);
    expect(systemPrompt(large, 1)).toContain(finance.text);
    expect(small.doGenerateCalls[1].prompt[0].content).toContain(finance.text);

    vi.mocked(visitorId).mockResolvedValue('ben');
    await converse('Hi');
    expect(systemPrompt(large, 2)).toBe(SYSTEM_PROMPT);
  });

  it('reads and keeps nothing for a caller without an ID', async () => {
    await remember('undefined', [finance]);
    const { large, small } = useModels(JSON.stringify({ memories: [finance] }));
    await converse('I work in Finance.');

    expect(systemPrompt(large, 0)).toBe(SYSTEM_PROMPT);
    expect(small.doGenerateCalls).toHaveLength(0);
    expect(await query('SELECT visitor FROM memories')).toHaveLength(1);
  });

  it('keeps nothing once the visitor has asked to forget everything', async () => {
    vi.mocked(visitorId).mockResolvedValue('ana');
    useModels(JSON.stringify({ memories: [finance] }));
    const response = await post({ id: 'c1', messages: [user('Hi')] });
    await response.text();
    await forgetAll('ana');
    await (vi.mocked(after).mock.calls[0][0] as () => Promise<void>)();
    expect(await listMemories('ana')).toEqual([]);
  });

  it('only logs when the extraction fails', async () => {
    vi.mocked(visitorId).mockResolvedValue('ana');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    useModels(JSON.stringify({ unexpected: true }));
    await converse('I work in Finance.');

    expect(log).toHaveBeenCalledWith(
      'Could not store memories:',
      expect.any(Error)
    );
    expect(await listMemories('ana')).toEqual([]);
    log.mockRestore();
  });
});

describe('a conversation over the budget', () => {
  it('sends the first and recent messages, with a summary of the rest', async () => {
    const { large, small } = useModels('They read a long page.');
    const response = await post({
      id: 'c1',
      messages: [
        user('I am planning the Lisbon move.'),
        {
          id: 'm2',
          role: 'assistant',
          parts: [
            { type: 'reasoning', text: 'THOUGHT' },
            { type: 'text', text: `${'x'.repeat(100_000)} PAGE` },
          ],
        },
        { ...user('What was I planning?'), id: 'm3' },
      ],
    });
    expect(response.status).toBe(200);
    await response.text();

    expect(JSON.stringify(small.doGenerateCalls[0].prompt)).toContain('PAGE');
    const [system, ...sent] = large.doStreamCalls[0].prompt;
    expect(system.content).toContain(
      'Earlier in this conversation: They read a long page.'
    );
    expect(JSON.stringify(sent)).toContain('I am planning the Lisbon move.');
    expect(JSON.stringify(sent)).toContain('What was I planning?');
    expect(JSON.stringify(sent)).not.toContain('PAGE');
  });
});
