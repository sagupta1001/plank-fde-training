import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { tool, type LanguageModel, type ToolSet } from 'ai';
import { env } from './env';
import { anthropic, openai } from './providers';
import { runTool, type Tool } from './tools';

/** Each provider's model list, with the AI SDK adapter that calls it. */
const providers = [
  {
    ...anthropic(),
    adapter: (id: string) =>
      createAnthropic({ apiKey: env.ANTHROPIC_API_KEY })(id),
  },
  {
    ...openai(),
    adapter: (id: string) => createOpenAI({ apiKey: env.OPENAI_API_KEY })(id),
  },
];

/**
 * The model that answers in the web chat, from CHAT_PROVIDER and CHAT_MODEL.
 * 'small' is the small model of the same provider, for work behind the scenes.
 */
export function chatModel(
  choice: 'small' | { provider?: string; model?: string } = {}
): Exclude<LanguageModel, string> {
  const { provider: name = env.CHAT_PROVIDER || 'anthropic', model } =
    choice === 'small' ? {} : { model: env.CHAT_MODEL, ...choice };
  const provider = providers.find((each) => each.name === name);
  if (!provider) {
    const names = providers.map((each) => each.name).join(' or ');
    throw new Error(`CHAT_PROVIDER must be ${names}, not ${name}`);
  }
  if (choice === 'small') return provider.adapter(provider.small.id);
  return provider.adapter(model || provider.models[0].id);
}

/**
 * Maps the registry's tools into the shape that the AI SDK runs. Visitors can
 * see a failure, so the details of an internal one go to the log instead.
 */
export function chatTools(tools: readonly Tool[]): ToolSet {
  return Object.fromEntries(
    tools.map(({ name, description, input, internal }) => [
      name,
      tool({
        description,
        inputSchema: input,
        execute: async (value: unknown, { abortSignal }) => {
          // Nothing should start once the user has pressed Stop.
          abortSignal?.throwIfAborted();
          const { result, failed } = await runTool(tools, name, value);
          // The SDK marks a call as failed only when it throws.
          if (failed && internal) {
            console.error(`${name} failed: ${result}`);
            throw new Error(
              `${name} failed because of a problem on the server`
            );
          }
          if (failed) throw new Error(result);
          return result;
        },
      }),
    ])
  );
}
