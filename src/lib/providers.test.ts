// @vitest-environment node
// The SDKs refuse to run in a browser, which is what jsdom looks like.
import type Anthropic from '@anthropic-ai/sdk';
import type OpenAI from 'openai';
import { describe, expect, it, vi } from 'vitest';
import { anthropic, openai, type Completion } from './providers';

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

/** A fetch that answers every call with these events, as the APIs send them. */
function fakeFetch(events: (AnthropicEvent | OpenAIEvent)[]) {
  const body = events
    .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
    .join('');
  return vi.fn<typeof fetch>(
    async () =>
      new Response(body, { headers: { 'content-type': 'text/event-stream' } })
  );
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

function sentRequest(fetch: ReturnType<typeof fakeFetch>) {
  const [url, init] = fetch.mock.calls[0];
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

    const usage = await anthropic({ apiKey: 'key', fetch }).stream(
      completion,
      (text) => texts.push(text)
    );

    expect(texts).toEqual(['Good', ', ', 'thanks']);
    expect(usage).toEqual({ inputTokens: 32, outputTokens: 42 });
  });

  it('sends the completion in the request body', async () => {
    const fetch = fakeFetch([...reply, ...end('end_turn')]);
    await anthropic({ apiKey: 'key', fetch }).stream(completion, () => {});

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
      () => {}
    );
    expect(sentRequest(fetch).body.output_config).toEqual({ effort: 'low' });
  });

  it('rejects a temperature without calling the API', async () => {
    const fetch = fakeFetch([]);
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(
        { ...completion, temperature: 0 },
        () => {}
      )
    ).rejects.toThrow('temperature');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('throws when Claude refuses', async () => {
    const fetch = fakeFetch([...start, ...end('refusal')]);
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(completion, () => {})
    ).rejects.toThrow('declined');
  });

  it('throws when the stream ends early', async () => {
    const fetch = fakeFetch(reply);
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(completion, () => {})
    ).rejects.toThrow();
  });

  it.each([429, 529])('retries a %i three times, then throws', async (code) => {
    const fetch = failingFetch(code);
    await expect(
      anthropic({ apiKey: 'key', fetch }).stream(completion, () => {})
    ).rejects.toMatchObject({ status: code });
    expect(fetch).toHaveBeenCalledTimes(4);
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

    const usage = await openai({ apiKey: 'key', fetch }).stream(
      completion,
      (text) => texts.push(text)
    );

    expect(texts).toEqual(['Good', ', ', 'thanks']);
    expect(usage).toEqual({ inputTokens: 20, outputTokens: 42 });
  });

  it('sends the completion in the request body', async () => {
    const fetch = fakeFetch([...reply, completed]);
    await openai({ apiKey: 'key', fetch }).stream(completion, () => {});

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
      () => {}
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
    const onText = vi.fn();
    const fetch = fakeFetch([refusal, completed]);
    await openai({ apiKey: 'key', fetch }).stream(completion, onText);
    expect(onText).toHaveBeenCalledWith('I cannot help with that');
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
      openai({ apiKey: 'key', fetch }).stream(completion, () => {})
    ).rejects.toThrow('The model crashed');
  });

  it('throws when the stream ends early', async () => {
    const fetch = fakeFetch(reply);
    await expect(
      openai({ apiKey: 'key', fetch }).stream(completion, () => {})
    ).rejects.toThrow('ended before');
  });

  it.each([429, 503])('retries a %i three times, then throws', async (code) => {
    const fetch = failingFetch(code);
    await expect(
      openai({ apiKey: 'key', fetch }).stream(completion, () => {})
    ).rejects.toMatchObject({ status: code });
    expect(fetch).toHaveBeenCalledTimes(4);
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
    await expect(provider.stream(completion, () => {})).rejects.toThrow();
  });
});
