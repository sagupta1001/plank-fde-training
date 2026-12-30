import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { toResponseInputItems } from 'openai/lib/responses/ResponseInputItems';
import { z } from 'zod';
import { env } from './env';
import { runTool, type Tool, type ToolCall } from './tools';

/** US dollars per million tokens. */
export type Price = { input: number; output: number };

export type Model = {
  id: string;
  /** Left out when none is published, so that a cost is never guessed. */
  price?: Price;
};

/** One entry of a conversation, in a form that every provider can read. */
export type Message =
  | { role: 'user' | 'assistant'; content: string }
  /** A tool call that the assistant made, with its result. */
  | { role: 'tool'; call: ToolCall };

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

export type Effort = (typeof EFFORTS)[number];

export type Completion = {
  model: string;
  system?: string;
  messages: Message[];
  /** Caps the whole output, which includes any thinking. */
  maxTokens: number;
  /** How hard the model thinks. Left out, the model uses its own default. */
  effort?: Effort;
  /** Newer models reject this, and every Claude model does. */
  temperature?: number;
  /** What the model may call before it answers. */
  tools?: readonly Tool[];
};

export type Usage = { inputTokens: number; outputTokens: number };

export type StreamEvents = {
  /** Each piece of the reply. Text can also come before a tool call. */
  text(delta: string): void;
  /** Each tool call, once it has run. */
  tool(call: ToolCall): void;
  /** What each round used, as it ends, so a later failure cannot hide it. */
  usage(usage: Usage): void;
};

export type Outcome = {
  /** True when a limit cut the reply off. A call it was making never ran. */
  truncated: boolean;
};

export type Provider = {
  name: string;
  /** The first model is the default. */
  models: [Model, ...Model[]];
  /** For simple steps in a chain of calls, such as planning. */
  small: Model;
  /** For the steps that need more care, such as writing. */
  large: Model;
  /**
   * Streams one reply, and runs the tools that the model calls on the way.
   */
  stream(completion: Completion, events: StreamEvents): Promise<Outcome>;
};

type ProviderOptions = { apiKey?: string; fetch?: typeof fetch };

const MAX_RETRIES = 3;

/** How many times one turn may call the model. The last must be an answer. */
export const MAX_ROUNDS = 8;

// Standard rates from https://platform.claude.com/docs/en/about-claude/pricing
const OPUS = { id: 'claude-opus-5-6', price: { input: 4, output: 20 } };
const SONNET = { id: 'claude-sonnet-5-6', price: { input: 2, output: 10 } };
// For prompts of up to 100K tokens. Longer ones cost more.
const HAIKU = { id: 'claude-haiku-5-5', price: { input: 0.1, output: 0.5 } };

// Standard rates from https://developers.openai.com/api/docs/pricing, for
// prompts of up to 272K tokens. Longer ones cost more.
const ASTRA = { id: 'gpt-6.3-astra', price: { input: 8, output: 40 } };
const SOL = { id: 'gpt-6.2-sol', price: { input: 2, output: 10 } };
const TERRA = { id: 'gpt-6.1-terra', price: { input: 1, output: 5 } };
const LUNA = { id: 'gpt-6-luna', price: { input: 0.1, output: 0.5 } };

export function anthropic(options: ProviderOptions = {}): Provider {
  // Created on first use, so a missing key fails the request, not the switch.
  let client: Anthropic | undefined;

  return {
    name: 'anthropic',
    models: [OPUS, SONNET, HAIKU],
    small: HAIKU,
    large: SONNET,
    async stream(completion, events) {
      const { model, system, maxTokens, effort, tools = [] } = completion;
      if (completion.temperature !== undefined) {
        throw new Error('Claude models do not accept a temperature');
      }
      client ??= new Anthropic({
        apiKey: env.ANTHROPIC_API_KEY,
        ...options,
        maxRetries: MAX_RETRIES,
      });

      const definitions = tools.map(({ name, description, input }) => ({
        name,
        description,
        input_schema: z.toJSONSchema(input) as Anthropic.Tool.InputSchema,
      }));
      const messages = completion.messages.flatMap(toAnthropic);

      for (let round = 1; ; round += 1) {
        const { content, stop_reason, usage } = await client.messages
          .stream({
            model,
            system,
            messages,
            max_tokens: maxTokens,
            output_config: effort && { effort },
            ...(tools.length > 0 && {
              tools: definitions,
              tool_choice: { type: round < MAX_ROUNDS ? 'auto' : 'none' },
            }),
          })
          .on('text', (text) => events.text(text))
          .finalMessage();

        events.usage({
          // Anthropic counts cached input separately, and OpenAI does not.
          inputTokens:
            usage.input_tokens +
            (usage.cache_creation_input_tokens ?? 0) +
            (usage.cache_read_input_tokens ?? 0),
          outputTokens: usage.output_tokens,
        });

        // A refusal is a successful response, often with no text at all.
        if (stop_reason === 'refusal') {
          throw new Error('Claude declined to answer this request');
        }
        // Any other reason ends the turn. After max_tokens, the content can
        // hold a call whose input was cut off, which must never run.
        if (stop_reason !== 'tool_use' || round === MAX_ROUNDS) {
          return {
            truncated:
              stop_reason === 'max_tokens' ||
              stop_reason === 'model_context_window_exceeded',
          };
        }

        const results = await Promise.all(
          content
            .filter((block) => block.type === 'tool_use')
            .map(async ({ id, name, input }) => {
              const call = await runTool(tools, name, input);
              events.tool(call);
              return toolResult(id, call);
            })
        );
        // The whole content goes back, because it can include thinking.
        messages.push(
          { role: 'assistant', content },
          { role: 'user', content: results }
        );
      }
    },
  };
}

function toolResult(
  id: string,
  { result, failed }: ToolCall
): Anthropic.ToolResultBlockParam {
  return {
    type: 'tool_result',
    tool_use_id: id,
    content: result,
    is_error: failed,
  };
}

/**
 * The index becomes the call's ID, which only has to pair it with its result.
 * An ID from the provider would mean nothing to the other one.
 */
function toAnthropic(
  message: Message,
  index: number
): Anthropic.MessageParam[] {
  if (message.role !== 'tool') return [message];
  const { call } = message;
  const id = `call_${index}`;
  // Claude accepts only an object, and a failed call can hold anything.
  const input = z.record(z.string(), z.unknown()).safeParse(call.input);
  return [
    {
      role: 'assistant',
      content: [
        {
          type: 'tool_use',
          id,
          name: call.name,
          input: input.success ? input.data : { invalid: call.input },
        },
      ],
    },
    { role: 'user', content: [toolResult(id, call)] },
  ];
}

export function openai(options: ProviderOptions = {}): Provider {
  let client: OpenAI | undefined;

  return {
    name: 'openai',
    models: [ASTRA, SOL, TERRA, LUNA],
    small: LUNA,
    large: SOL,
    async stream(completion, events) {
      const { model, system, maxTokens, effort, tools = [] } = completion;
      client ??= new OpenAI({
        apiKey: env.OPENAI_API_KEY,
        ...options,
        maxRetries: MAX_RETRIES,
      });

      const definitions = tools.map(({ name, description, input }) => ({
        type: 'function' as const,
        name,
        description,
        parameters: z.toJSONSchema(input),
        strict: true,
      }));
      const input = completion.messages.flatMap(toOpenAI);

      for (let round = 1; ; round += 1) {
        const stream = await client.responses.create({
          model,
          instructions: system,
          input,
          max_output_tokens: maxTokens,
          reasoning: effort && { effort },
          temperature: completion.temperature,
          ...(tools.length > 0 && {
            tools: definitions,
            tool_choice: round < MAX_ROUNDS ? 'auto' : 'none',
          }),
          // Otherwise OpenAI keeps the response for later retrieval.
          store: false,
          stream: true,
        });
        const { status, output, usage } = await readResponse(stream, (text) =>
          events.text(text)
        );
        if (!usage) throw new Error('OpenAI did not report token usage');
        events.usage({
          inputTokens: usage.input_tokens,
          outputTokens: usage.output_tokens,
        });

        // An incomplete response can hold a call whose arguments were cut off,
        // which must never run.
        const calls = output.filter((item) => item.type === 'function_call');
        const truncated = status === 'incomplete';
        if (truncated || calls.length === 0 || round === MAX_ROUNDS) {
          return { truncated };
        }

        const results = await Promise.all(
          calls.map(async (item) => {
            const call = await runTool(
              tools,
              item.name,
              parseArguments(item.arguments)
            );
            events.tool(call);
            return functionCallOutput(item.call_id, call);
          })
        );
        // The whole output goes back, because a reasoning model needs its
        // reasoning items in order to continue.
        input.push(...toResponseInputItems(output), ...results);
      }
    },
  };
}

function functionCallOutput(
  id: string,
  { result, failed }: ToolCall
): OpenAI.Responses.ResponseInputItem.FunctionCallOutput {
  return {
    type: 'function_call_output',
    call_id: id,
    // This API has no field that marks a result as an error.
    output: failed ? `Error: ${result}` : result,
  };
}

/** Like toAnthropic, and uses the index as the call's ID in the same way. */
function toOpenAI(
  message: Message,
  index: number
): OpenAI.Responses.ResponseInput {
  if (message.role !== 'tool') return [message];
  const { call } = message;
  const id = `call_${index}`;
  return [
    {
      type: 'function_call',
      call_id: id,
      name: call.name,
      arguments: JSON.stringify(call.input),
    },
    functionCallOutput(id, call),
  ];
}

/** Passes on the text of one response, then returns the finished response. */
async function readResponse(
  stream: AsyncIterable<OpenAI.Responses.ResponseStreamEvent>,
  onText: StreamEvents['text']
): Promise<OpenAI.Responses.Response> {
  for await (const event of stream) {
    switch (event.type) {
      case 'response.output_text.delta':
      case 'response.refusal.delta':
        onText(event.delta);
        break;
      case 'response.completed':
        return event.response;
      case 'response.incomplete':
        return { ...event.response, status: 'incomplete' };
      case 'response.failed':
        throw new Error(
          event.response.error?.message ?? 'OpenAI failed to respond'
        );
    }
  }
  throw new Error('The OpenAI stream ended before the reply was finished');
}

/** Returns text that is not JSON as it is, for the tool's schema to refuse. */
function parseArguments(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
