// @vitest-environment node
// The SDKs refuse to run in a browser, which is what jsdom looks like.
import type Anthropic from '@anthropic-ai/sdk';
import type OpenAI from 'openai';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  anthropic,
  openai,
  type Completion,
  type StreamEvents,
  type Usage,
} from './providers';
import { tool, type ToolCall } from './tools';

type AnthropicEvent = Anthropic.RawMessageStreamEvent;
type OpenAIEvent = OpenAI.Responses.ResponseStreamEvent;

const completion: Completion = {
  model: 'some-model',
  system: 'Be brief.',
  messages: [
    { role: 'user', content: 'Hi' },
    { role: 'assistant', content: 'Hello' },
    { role: 'user', content: 'How are you?' },
  ],
  maxTokens: 500,
};

const ignore: StreamEvents = {
  text: () => {},
  tool: () => {},
  usage: () => {},
};

const multiply = vi.fn(async ({ a, b }: { a: number; b: number }) => {
  if (a === 0) throw new Error('Nothing to multiply');
  return String(a * b);
});
const tools = [
  tool({
    name: 'multiply',
    description: 'Multiplies two numbers.',
    input: z.object({ a: z.number(), b: z.number() }),
    run: multiply,
  }),
];
const parameters = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: { a: { type: 'number' }, b: { type: 'number' } },
  required: ['a', 'b'],
  additionalProperties: false,
};

/** A conversation in which earlier turns called tools. */
const history: Completion = {
  ...completion,
  messages: [
    { role: 'user', content: 'Multiply' },
    {
      role: 'tool',
      call: { name: 'multiply', input: { a: 6 }, result: '42', failed: false },
    },
    {
      role: 'tool',
      call: { name: 'multiply', input: '{"a":', result: 'Bad', failed: true },
    },
    { role: 'user', content: 'And?' },
  ],
};

/** The calls each round trip test makes, and what the terminal is told. */
const badInput = expect.stringContaining('Invalid input for multiply');
const expectedCalls: ToolCall[] = [
  { name: 'multiply', input: { a: 6, b: 7 }, result: '42', failed: false },
  { name: 'multiply', input: { a: 'x' }, result: badInput, failed: true },
  {
    name: 'multiply',
    input: { a: 0, b: 1 },
    result: 'Nothing to multiply',
    failed: true,
  },
];

beforeEach(() => {
  multiply.mockClear();
});

/** Answers each call with the next stream, and repeats the last one. */
function fakeFetch(...streams: (AnthropicEvent | OpenAIEvent)[][]) {
  let next = 0;
  return vi.fn<typeof fetch>(async () => {
    const events = streams[Math.min(next, streams.length - 1)];
    next += 1;
    const body = events
      .map(
        (event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
      )
      .join('');
    return new Response(body, {
      headers: { 'content-type': 'text/event-stream' },
    });
  });
}

/** A fetch that always fails, and asks the SDK to retry almost at once. */
function failingFetch(status: number) {
  return vi.fn<typeof fetch>(async () =>
    Response.json(
      { error: { type: 'some_error', message: 'Try later' } },
      { status, headers: { 'retry-after-ms': '1' } }
    )
  );
}

function sentRequest(fetch: ReturnType<typeof fakeFetch>, index = 0) {
  const [url, init] = fetch.mock.calls[index];
  return { url: String(url), body: JSON.parse(String(init?.body)) };
}

describe('anthropic', () => {
  const message: Anthropic.Message = {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'some-model',
    content: [],
    container: null,
    diagnostics: null,
    stop_details: null,
    stop_reason: null,
    stop_sequence: null,
    usage: {
      cache_creation: null,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      inference_geo: null,
      input_tokens: 1,
      output_tokens: 1,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: null,
      speed: null,
    },
  };

  const start: AnthropicEvent[] = [
    { type: 'message_start', message },
    {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'text', text: '', citations: null },
    },
  ];

  const delta = (text: string): AnthropicEvent => ({
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'text_delta', text },
  });

  const end = (stop_reason: Anthropic.StopReason): AnthropicEvent[] => [
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: {
        container: null,
        stop_details: null,
        stop_reason,
        stop_sequence: null,
      },
      usage: {
        cache_creation_input_tokens: 5,
        cache_read_input_tokens: 7,
        input_tokens: 20,
        output_tokens: 42,
        output_tokens_details: null,
        server_tool_use: null,
      },
    },
    { type: 'message_stop' },
  ];

  const reply = [...start, delta('Good'), delta(', '), delta('thanks')];

  it('streams text in order and takes usage from the final event', async () => {
    const fetch = fakeFetch([...reply, ...end('end_turn')]);
    const texts: string[] = [];
    const used: Usage[] = [];

    const outcome = await anthropic({ apiKey: 'key', fetch }).stream(
      completion,
      {
        ...ignore,
        text: (delta) => texts.push(delta),
        usage: (usage) => used.push(usage),
      }
    );

    expect(texts).toEqual(['Good', ', ', 'thanks']);
    expect(used).toEqual([{ inputTokens: 32, outputTokens: 42 }]);
    expect(outcome).toEqual({ truncated: false });
  });

  it('sends the completion in the request body', async () => {
    const fetch = fakeFetch([...reply, ...end('end_turn')]);
    await anthropic({ apiKey: 'key', fetch }).stream(completion, ignore);

    const { url, body } = sentRequest(fetch);
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(body).toEqual({
      model: 'some-model',
      system: 'Be brief.',
      messages: completion.messages,
      max_tokens: 500,
      stream: true,
    });
  });

  it('sends the effort', async () => {
    const fetch = fakeFetch([...reply, ...end('end_turn')]);
    await anthropic({ apiKey: 'key', fetch }).stream(
      { ...completion, effort: 'low' },
      ignore
    );
    expect(sentRequest(fetch).body.output_config).toEqual({ effort: 'low' });
  });

  it('rejects a temperature without calling the API', async () => {
    const fetch = fakeFetch([]);
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(
        { ...completion, temperature: 0 },
        ignore
      )
    ).rejects.toThrow('temperature');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports the usage of a round before a later one fails', async () => {
    const fetch = fakeFetch(calling('tool_use', '{"a":6,"b":7}'), reply);
    const usage = vi.fn();
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(
        { ...completion, tools },
        { ...ignore, usage }
      )
    ).rejects.toThrow();
    expect(usage.mock.calls).toEqual([[{ inputTokens: 32, outputTokens: 42 }]]);
  });

  it('throws when Claude refuses', async () => {
    const fetch = fakeFetch([...start, ...end('refusal')]);
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(completion, ignore)
    ).rejects.toThrow('declined');
  });

  it('throws when the stream ends early', async () => {
    const fetch = fakeFetch(reply);
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(completion, ignore)
    ).rejects.toThrow();
  });

  it.each([429, 529])('retries a %i three times, then throws', async (code) => {
    const fetch = failingFetch(code);
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(completion, ignore)
    ).rejects.toMatchObject({ status: code });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  /** A tool_use block, with its input in two pieces as the API streams it. */
  const toolUse = (
    index: number,
    id: string,
    json: string
  ): AnthropicEvent[] => [
    {
      type: 'content_block_start',
      index,
      content_block: {
        type: 'tool_use',
        id,
        name: 'multiply',
        input: {},
        caller: { type: 'direct' },
      },
    },
    ...[json.slice(0, 4), json.slice(4)].map(
      (partial_json): AnthropicEvent => ({
        type: 'content_block_delta',
        index,
        delta: { type: 'input_json_delta', partial_json },
      })
    ),
    { type: 'content_block_stop', index },
  ];

  /** Text, then these tool_use blocks. */
  const calling = (
    reason: Anthropic.StopReason,
    ...inputs: string[]
  ): AnthropicEvent[] => {
    const [textStop, ...rest] = end(reason);
    return [
      ...start,
      delta('Let me see'),
      textStop,
      ...inputs.flatMap((json, i) => toolUse(i + 1, `toolu_${i + 1}`, json)),
      ...rest,
    ];
  };

  it('runs the calls, and sends every result back in one message', async () => {
    const fetch = fakeFetch(
      calling('tool_use', '{"a":6,"b":7}', '{"a":"x"}', '{"a":0,"b":1}'),
      [...reply, ...end('end_turn')]
    );
    const text: string[] = [];
    const calls: ToolCall[] = [];
    const used: Usage[] = [];
    const outcome = await anthropic({ apiKey: 'key', fetch }).stream(
      { ...completion, tools },
      {
        text: (delta) => text.push(delta),
        tool: (call) => calls.push(call),
        usage: (u) => used.push(u),
      }
    );

    expect(text).toEqual(['Let me see', 'Good', ', ', 'thanks']);
    expect(calls).toHaveLength(3);
    expect(calls).toEqual(expect.arrayContaining(expectedCalls));
    const round = { inputTokens: 32, outputTokens: 42 };
    expect(used).toEqual([round, round]);
    expect(outcome).toEqual({ truncated: false });
    expect(fetch).toHaveBeenCalledTimes(2);

    expect(sentRequest(fetch).body).toMatchObject({
      messages: completion.messages,
      tools: [
        {
          name: 'multiply',
          description: 'Multiplies two numbers.',
          input_schema: parameters,
        },
      ],
      tool_choice: { type: 'auto' },
    });
    const { messages } = sentRequest(fetch, 1).body;
    expect(messages.slice(0, 3)).toEqual(completion.messages);
    expect(messages.slice(3)).toEqual([
      {
        role: 'assistant',
        content: [
          expect.objectContaining({ type: 'text', text: 'Let me see' }),
          expect.objectContaining({ id: 'toolu_1', input: { a: 6, b: 7 } }),
          expect.objectContaining({ id: 'toolu_2', input: { a: 'x' } }),
          expect.objectContaining({ id: 'toolu_3', input: { a: 0, b: 1 } }),
        ],
      },
      {
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: 'toolu_1',
            content: '42',
            is_error: false,
          },
          {
            type: 'tool_result',
            tool_use_id: 'toolu_2',
            content: badInput,
            is_error: true,
          },
          {
            type: 'tool_result',
            tool_use_id: 'toolu_3',
            content: 'Nothing to multiply',
            is_error: true,
          },
        ],
      },
    ]);
  });

  it.each(['{"a":6,"b":7', '{"a":6,"b":7}'])(
    'runs nothing when max_tokens cuts the reply off at %s',
    async (json) => {
      const fetch = fakeFetch(calling('max_tokens', json));
      const onTool = vi.fn();
      const outcome = await anthropic({ apiKey: 'key', fetch }).stream(
        { ...completion, tools },
        { ...ignore, tool: onTool }
      );

      expect(multiply).not.toHaveBeenCalled();
      expect(onTool).not.toHaveBeenCalled();
      expect(fetch).toHaveBeenCalledOnce();
      expect(outcome).toEqual({ truncated: true });
    }
  );

  it('sends the tool calls of earlier turns with their results', async () => {
    const fetch = fakeFetch([...reply, ...end('end_turn')]);
    await anthropic({ apiKey: 'key', fetch }).stream(history, ignore);

    const use = { type: 'tool_use', name: 'multiply' };
    const result = { type: 'tool_result' };
    expect(sentRequest(fetch).body.messages).toEqual([
      { role: 'user', content: 'Multiply' },
      {
        role: 'assistant',
        content: [{ ...use, id: 'call_1', input: { a: 6 } }],
      },
      {
        role: 'user',
        content: [
          { ...result, tool_use_id: 'call_1', content: '42', is_error: false },
        ],
      },
      {
        role: 'assistant',
        content: [{ ...use, id: 'call_2', input: { invalid: '{"a":' } }],
      },
      {
        role: 'user',
        content: [
          { ...result, tool_use_id: 'call_2', content: 'Bad', is_error: true },
        ],
      },
      { role: 'user', content: 'And?' },
    ]);
  });

  it('stops after 8 rounds, and asks for an answer in the last', async () => {
    const fetch = fakeFetch(calling('tool_use', '{"a":6,"b":7}'));
    await anthropic({ apiKey: 'key', fetch }).stream(
      { ...completion, tools },
      ignore
    );
    expect(fetch).toHaveBeenCalledTimes(8);
    expect(multiply).toHaveBeenCalledTimes(7);
    expect(sentRequest(fetch, 6).body.tool_choice).toEqual({ type: 'auto' });
    expect(sentRequest(fetch, 7).body.tool_choice).toEqual({ type: 'none' });
  });
});

describe('openai', () => {
  const response: OpenAI.Responses.Response = {
    id: 'resp_1',
    object: 'response',
    access_programs: null,
    created_at: 0,
    error: null,
    incomplete_details: null,
    instructions: null,
    metadata: null,
    model: 'some-model',
    output: [],
    output_text: '',
    parallel_tool_calls: true,
    temperature: null,
    tool_choice: 'auto',
    tools: [],
    top_p: null,
    usage: {
      input_tokens: 20,
      input_tokens_details: { cache_write_tokens: 0, cached_tokens: 0 },
      output_tokens: 42,
      output_tokens_details: { reasoning_tokens: 0 },
      total_tokens: 62,
    },
  };

  const delta = (text: string, sequence_number: number): OpenAIEvent => ({
    type: 'response.output_text.delta',
    content_index: 0,
    delta: text,
    item_id: 'item_1',
    logprobs: [],
    output_index: 0,
    sequence_number,
  });

  const reply: OpenAIEvent[] = [
    {
      type: 'response.created',
      response: { ...response, usage: undefined },
      sequence_number: 0,
    },
    delta('Good', 1),
    delta(', ', 2),
    delta('thanks', 3),
  ];

  const completed: OpenAIEvent = {
    type: 'response.completed',
    response,
    sequence_number: 4,
  };

  it.each<OpenAIEvent>([
    completed,
    { type: 'response.incomplete', response, sequence_number: 4 },
  ])('streams text in order and takes usage from $type', async (finalEvent) => {
    const fetch = fakeFetch([...reply, finalEvent]);
    const texts: string[] = [];
    const used: Usage[] = [];

    const outcome = await openai({ apiKey: 'key', fetch }).stream(completion, {
      ...ignore,
      text: (delta) => texts.push(delta),
      usage: (usage) => used.push(usage),
    });

    expect(texts).toEqual(['Good', ', ', 'thanks']);
    expect(used).toEqual([{ inputTokens: 20, outputTokens: 42 }]);
    expect(outcome).toEqual({
      truncated: finalEvent.type === 'response.incomplete',
    });
  });

  it('sends the completion in the request body', async () => {
    const fetch = fakeFetch([...reply, completed]);
    await openai({ apiKey: 'key', fetch }).stream(completion, ignore);

    const { url, body } = sentRequest(fetch);
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(body).toEqual({
      model: 'some-model',
      instructions: 'Be brief.',
      input: completion.messages,
      max_output_tokens: 500,
      store: false,
      stream: true,
    });
  });

  it('sends the effort and the temperature', async () => {
    const fetch = fakeFetch([...reply, completed]);
    await openai({ apiKey: 'key', fetch }).stream(
      { ...completion, effort: 'low', temperature: 0 },
      ignore
    );
    expect(sentRequest(fetch).body).toMatchObject({
      reasoning: { effort: 'low' },
      temperature: 0,
    });
  });

  it('streams the text of a refusal', async () => {
    const refusal: OpenAIEvent = {
      type: 'response.refusal.delta',
      content_index: 0,
      delta: 'I cannot help with that',
      item_id: 'item_1',
      output_index: 0,
      sequence_number: 1,
    };
    const text = vi.fn();
    const fetch = fakeFetch([refusal, completed]);
    await openai({ apiKey: 'key', fetch }).stream(completion, {
      ...ignore,
      text,
    });
    expect(text).toHaveBeenCalledWith('I cannot help with that');
  });

  it('throws the message of a failed response', async () => {
    const fetch = fakeFetch([
      ...reply,
      {
        type: 'response.failed',
        response: {
          ...response,
          error: { code: 'server_error', message: 'The model crashed' },
        },
        sequence_number: 4,
      },
    ]);
    await expect(
      openai({ apiKey: 'key', fetch }).stream(completion, ignore)
    ).rejects.toThrow('The model crashed');
  });

  it('throws when the stream ends early', async () => {
    const fetch = fakeFetch(reply);
    await expect(
      openai({ apiKey: 'key', fetch }).stream(completion, ignore)
    ).rejects.toThrow('ended before');
  });

  it.each([429, 503])('retries a %i three times, then throws', async (code) => {
    const fetch = failingFetch(code);
    await expect(
      openai({ apiKey: 'key', fetch }).stream(completion, ignore)
    ).rejects.toMatchObject({ status: code });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  type Output = OpenAI.Responses.ResponseOutputItem;

  const reasoning: Output = {
    type: 'reasoning',
    id: 'rs_1',
    summary: [],
    encrypted_content: 'secret-thoughts',
  };
  const functionCall = (index: number, json: string): Output => ({
    type: 'function_call',
    id: `fc_${index}`,
    call_id: `call_${index}`,
    name: 'multiply',
    arguments: json,
    status: 'completed',
  });
  const calling = (...inputs: string[]): OpenAIEvent => ({
    type: 'response.completed',
    response: {
      ...response,
      status: 'completed',
      output: [
        reasoning,
        ...inputs.map((json, i) => functionCall(i + 1, json)),
      ],
    },
    sequence_number: 1,
  });

  it('runs the calls, and sends back the results and the reasoning', async () => {
    const fetch = fakeFetch(
      [calling('{"a":6,"b":7}', '{"a":"x"}', '{"a":0,"b":1}')],
      [...reply, completed]
    );
    const calls: ToolCall[] = [];
    const used: Usage[] = [];
    const outcome = await openai({ apiKey: 'key', fetch }).stream(
      { ...completion, tools },
      {
        ...ignore,
        tool: (call) => calls.push(call),
        usage: (u) => used.push(u),
      }
    );

    expect(calls).toHaveLength(3);
    expect(calls).toEqual(expect.arrayContaining(expectedCalls));
    const round = { inputTokens: 20, outputTokens: 42 };
    expect(used).toEqual([round, round]);
    expect(outcome).toEqual({ truncated: false });
    expect(fetch).toHaveBeenCalledTimes(2);

    expect(sentRequest(fetch).body).toMatchObject({
      input: completion.messages,
      tools: [
        {
          type: 'function',
          name: 'multiply',
          description: 'Multiplies two numbers.',
          parameters,
          strict: true,
        },
      ],
      tool_choice: 'auto',
    });
    const { input } = sentRequest(fetch, 1).body;
    expect(input.slice(0, 3)).toEqual(completion.messages);
    expect(input.slice(3)).toEqual([
      expect.objectContaining({
        type: 'reasoning',
        encrypted_content: 'secret-thoughts',
      }),
      expect.objectContaining({ type: 'function_call', call_id: 'call_1' }),
      expect.objectContaining({ type: 'function_call', call_id: 'call_2' }),
      expect.objectContaining({ type: 'function_call', call_id: 'call_3' }),
      { type: 'function_call_output', call_id: 'call_1', output: '42' },
      {
        type: 'function_call_output',
        call_id: 'call_2',
        output: expect.stringMatching(/^Error: Invalid input for multiply/),
      },
      {
        type: 'function_call_output',
        call_id: 'call_3',
        output: 'Error: Nothing to multiply',
      },
    ]);
  });

  it('sends the tool calls of earlier turns with their results', async () => {
    const fetch = fakeFetch([...reply, completed]);
    await openai({ apiKey: 'key', fetch }).stream(history, ignore);

    const call = { type: 'function_call', name: 'multiply' };
    const output = { type: 'function_call_output' };
    expect(sentRequest(fetch).body.input).toEqual([
      { role: 'user', content: 'Multiply' },
      { ...call, call_id: 'call_1', arguments: '{"a":6}' },
      { ...output, call_id: 'call_1', output: '42' },
      { ...call, call_id: 'call_2', arguments: JSON.stringify('{"a":') },
      { ...output, call_id: 'call_2', output: 'Error: Bad' },
      { role: 'user', content: 'And?' },
    ]);
  });

  it('reports arguments that are not JSON to the model', async () => {
    const fetch = fakeFetch([calling('{"a":')], [...reply, completed]);
    const onTool = vi.fn();
    await openai({ apiKey: 'key', fetch }).stream(
      { ...completion, tools },
      { ...ignore, tool: onTool }
    );
    expect(onTool).toHaveBeenCalledWith({
      name: 'multiply',
      input: '{"a":',
      result: badInput,
      failed: true,
    });
    expect(multiply).not.toHaveBeenCalled();
  });

  it.each(['{"a":6,"b":7', '{"a":6,"b":7}'])(
    'runs nothing when the token limit cuts the reply off at %s',
    async (json) => {
      const fetch = fakeFetch([
        {
          type: 'response.incomplete',
          response: { ...response, output: [functionCall(1, json)] },
          sequence_number: 1,
        },
      ]);
      const onTool = vi.fn();
      const outcome = await openai({ apiKey: 'key', fetch }).stream(
        { ...completion, tools },
        { ...ignore, tool: onTool }
      );
      expect(outcome).toEqual({ truncated: true });
      expect(multiply).not.toHaveBeenCalled();
      expect(onTool).not.toHaveBeenCalled();
      expect(fetch).toHaveBeenCalledOnce();
    }
  );

  it('stops after 8 rounds, and asks for an answer in the last', async () => {
    const fetch = fakeFetch([calling('{"a":6,"b":7}')]);
    await openai({ apiKey: 'key', fetch }).stream(
      { ...completion, tools },
      ignore
    );
    expect(fetch).toHaveBeenCalledTimes(8);
    expect(multiply).toHaveBeenCalledTimes(7);
    expect(sentRequest(fetch, 6).body.tool_choice).toBe('auto');
    expect(sentRequest(fetch, 7).body.tool_choice).toBe('none');
  });
});

describe('without a key', () => {
  it.each([
    { name: 'anthropic', create: anthropic },
    { name: 'openai', create: openai },
  ])('$name fails only at the request', async ({ create }) => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ error: { message: 'No API key' } }, { status: 401 })
    );
    const provider = create({ apiKey: undefined, fetch });
    await expect(provider.stream(completion, ignore)).rejects.toThrow();
  });
});
