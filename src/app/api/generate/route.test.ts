// @vitest-environment node
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatModel } from '@/lib/chat';
import { closeDatabase, query } from '@/lib/db';
import { allowMessage } from '@/lib/rate-limit';
import { createRequest } from '@/lib/requests';
import { LIMIT_ERROR } from '../chat/types';
import { POST } from './route';
import { ErrorResponseSchema } from './types';

vi.mock('@/lib/chat', () => ({ chatModel: vi.fn() }));

const PATCHES = [
  '{"op":"add","path":"/root","value":"page"}\n',
  '{"op":"add","path":"/elements/page","value":{"type":"Page","props":{"title":"Requests","description":null},"children":[]}}\n',
];

/** A fake model that answers with the 2 patches. */
function mockModel() {
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start', id: 't' },
          ...PATCHES.map((delta) => ({
            type: 'text-delta' as const,
            id: 't',
            delta,
          })),
          { type: 'text-end', id: 't' },
          {
            type: 'finish',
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
          },
        ],
      }),
    }),
  });
  vi.mocked(chatModel).mockReturnValue(model);
  return model;
}

const post = (body: unknown, contentType = 'application/json') =>
  POST(
    new Request('http://localhost/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );

/** Asks for a page, and returns what the model was sent. */
async function promptFor(body: unknown) {
  const model = mockModel();
  const response = await post(body);
  expect(response.status).toBe(200);
  await response.text();
  const [system, user] = model.doStreamCalls[0].prompt;
  return { instructions: String(system.content), user };
}

beforeEach(async () => {
  vi.mocked(chatModel).mockReset();
  await query('DELETE FROM chat_usage');
  await query('DELETE FROM requests');
});

afterAll(closeDatabase);

describe('POST /api/generate', () => {
  it('streams the patches of the model as plain text', async () => {
    mockModel();
    const response = await post({ prompt: 'A dashboard' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    expect(await response.text()).toBe(PATCHES.join(''));
  });

  it('puts the catalog and the live numbers in the instructions', async () => {
    await createRequest({ title: 'New laptop', details: 'x', team: 'support' });
    const { instructions, user } = await promptFor({ prompt: 'A dashboard' });

    expect(instructions).toContain('AVAILABLE COMPONENTS (22)');
    expect(instructions).toContain(
      'Use these numbers as they are and never invent figures'
    );
    expect(instructions).toContain('"total":1');
    expect(instructions).toContain('"byTeam":{"support":1}');
    expect(instructions).toContain('New laptop');
    expect(instructions).not.toContain('CURRENT PAGE');
    expect(user).toMatchObject({
      role: 'user',
      content: [{ type: 'text', text: 'A dashboard' }],
    });
  });

  it('adds the page on screen to the instructions of an edit', async () => {
    const currentSpec = {
      root: 'chart',
      elements: {
        chart: {
          type: 'BarChart',
          props: { title: null, data: { $state: '/teams' } },
          children: [],
        },
      },
      state: { teams: [{ label: 'support', value: 1 }] },
    };
    const { instructions } = await promptFor({
      prompt: 'Make the chart a pie',
      currentSpec,
    });
    expect(instructions).toContain('CURRENT PAGE');
    expect(instructions).toContain(JSON.stringify(currentSpec));
    expect(instructions).toContain('"total":0');
  });

  it('takes the empty spec of useUIStream as a new page', async () => {
    const { instructions } = await promptFor({
      prompt: 'A dashboard',
      currentSpec: { root: '', elements: {} },
    });
    expect(instructions).not.toContain('CURRENT PAGE');
  });

  it.each([
    ['no prompt', {}, 400],
    ['a blank prompt', { prompt: '  ' }, 400],
    ['a broken spec', { prompt: 'x', currentSpec: { root: 1 } }, 400],
    ['invalid JSON', '{', 400],
    ['a body that is too large', { prompt: 'x'.repeat(200_001) }, 413],
  ])('refuses %s', async (_, body, status) => {
    const response = await post(body);
    expect(response.status).toBe(status);
    ErrorResponseSchema.parse(await response.json());
    expect(chatModel).not.toHaveBeenCalled();
  });

  it('refuses a body that is not JSON', async () => {
    expect((await post('x', 'text/plain')).status).toBe(415);
  });

  it('shares the limit of the chat', async () => {
    for (let n = 0; n < 30; n++) await allowMessage('unknown');
    const response = await post({ prompt: 'A dashboard' });
    expect(response.status).toBe(429);
    expect(ErrorResponseSchema.parse(await response.json()).error).toBe(
      LIMIT_ERROR
    );
    expect(chatModel).not.toHaveBeenCalled();
  });
});
