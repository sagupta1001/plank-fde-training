import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { env } from './env';

/** US dollars per million tokens. */
export type Price = { input: number; output: number };

export type Model = {
  id: string;
  /** Left out when none is published, so that a cost is never guessed. */
  price?: Price;
};

export type Message = { role: 'user' | 'assistant'; content: string };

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
};

export type Usage = { inputTokens: number; outputTokens: number };

export type Provider = {
  name: string;
  /** The first model is the default. */
  models: [Model, ...Model[]];
  /** Calls `onText` with each piece of the reply, then resolves with usage. */
  stream(
    completion: Completion,
    onText: (text: string) => void
  ): Promise<Usage>;
};

type ProviderOptions = { apiKey?: string; fetch?: typeof fetch };

const MAX_RETRIES = 3;

// Standard rates from https://platform.claude.com/docs/en/about-claude/pricing
const ANTHROPIC_MODELS: Provider['models'] = [
  { id: 'claude-opus-5-6', price: { input: 4, output: 20 } },
  { id: 'claude-sonnet-5-6', price: { input: 2, output: 10 } },
  // For prompts of up to 100K tokens. Longer ones cost more.
  { id: 'claude-haiku-5-5', price: { input: 0.1, output: 0.5 } },
];

// Standard rates from https://developers.openai.com/api/docs/pricing, for
// prompts of up to 272K tokens. Longer ones cost more.
const OPENAI_MODELS: Provider['models'] = [
  { id: 'gpt-6.3-astra', price: { input: 8, output: 40 } },
  { id: 'gpt-6.2-sol', price: { input: 2, output: 10 } },
  { id: 'gpt-6.1-terra', price: { input: 1, output: 5 } },
  { id: 'gpt-6-luna', price: { input: 0.1, output: 0.5 } },
];

export function anthropic(options: ProviderOptions = {}): Provider {
  // Created on first use, so a missing key fails the request, not the switch.
  let client: Anthropic | undefined;

  return {
    name: 'anthropic',
    models: ANTHROPIC_MODELS,
    async stream(completion, onText) {
      const { model, system, messages, maxTokens, effort } = completion;
      if (completion.temperature !== undefined) {
        throw new Error('Claude models do not accept a temperature');
      }
      client ??= new Anthropic({
        apiKey: env.ANTHROPIC_API_KEY,
        ...options,
        maxRetries: MAX_RETRIES,
      });

      const { stop_reason, usage } = await client.messages
        .stream({
          model,
          system,
          messages,
          max_tokens: maxTokens,
          output_config: effort && { effort },
        })
        .on('text', (text) => onText(text))
        .finalMessage();

      // A refusal is a successful response, often with no text at all.
      if (stop_reason === 'refusal') {
        throw new Error('Claude declined to answer this request');
      }
      return {
        // Anthropic counts cached input separately, and OpenAI does not.
        inputTokens:
          usage.input_tokens +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0),
        outputTokens: usage.output_tokens,
      };
    },
  };
}

export function openai(options: ProviderOptions = {}): Provider {
  let client: OpenAI | undefined;

  return {
    name: 'openai',
    models: OPENAI_MODELS,
    async stream(completion, onText) {
      const { model, system, messages, maxTokens, effort } = completion;
      client ??= new OpenAI({
        apiKey: env.OPENAI_API_KEY,
        ...options,
        maxRetries: MAX_RETRIES,
      });

      const events = await client.responses.create({
        model,
        instructions: system,
        input: messages,
        max_output_tokens: maxTokens,
        reasoning: effort && { effort },
        temperature: completion.temperature,
        // Otherwise OpenAI keeps the response for later retrieval.
        store: false,
        stream: true,
      });

      for await (const event of events) {
        switch (event.type) {
          case 'response.output_text.delta':
          case 'response.refusal.delta':
            onText(event.delta);
            break;
          case 'response.completed':
          case 'response.incomplete': {
            const { usage } = event.response;
            if (!usage) throw new Error('OpenAI did not report token usage');
            return {
              inputTokens: usage.input_tokens,
              outputTokens: usage.output_tokens,
            };
          }
          case 'response.failed':
            throw new Error(
              event.response.error?.message ?? 'OpenAI failed to respond'
            );
        }
      }
      throw new Error('The OpenAI stream ended before the reply was finished');
    },
  };
}
