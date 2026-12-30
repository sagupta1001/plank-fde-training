/**
 * A chat with WorkBot in the terminal: `pnpm chat`. Replies and command output
 * go to stdout, and errors to stderr.
 */
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { anthropic, EFFORTS, openai } from '../src/lib/providers.ts';
import { research } from '../src/lib/research.ts';
import { Session } from '../src/lib/session.ts';
import { SYSTEM_PROMPT } from '../src/lib/system-prompt.ts';
import { createTools, type ToolCall } from '../src/lib/tools.ts';

const PROMPT = '> ';

const HELP = `/model [provider] [model]  switch models, or list them
/system [text]             show or replace the system prompt
/research <question>       answer from the policies and the web, with sources
/cost                      show the tokens and dollars used so far
/help                      show this list
/exit                      leave the chat`;

const providers = [anthropic(), openai()];

const FlagsSchema = z.object({
  provider: z.enum(providers.map(({ name }) => name)).default('anthropic'),
  model: z.string().min(1).optional(),
  effort: z.enum(EFFORTS).optional(),
  // An empty value would otherwise become 0.
  temperature: z
    .string()
    .trim()
    .min(1)
    .transform(Number)
    .pipe(z.number().min(0).max(2))
    .optional(),
  'max-tokens': z.coerce.number().int().positive().default(16_000),
});

function readFlags() {
  try {
    const { values } = parseArgs({
      options: {
        provider: { type: 'string' },
        model: { type: 'string' },
        effort: { type: 'string' },
        temperature: { type: 'string' },
        'max-tokens': { type: 'string' },
      },
    });
    return FlagsSchema.parse(values);
  } catch (error) {
    console.error(
      error instanceof z.ZodError ? z.prettifyError(error) : errorText(error)
    );
    process.exit(1);
  }
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function findProvider(name: string) {
  return providers.find((provider) => provider.name === name);
}

function listModels(session: Session) {
  const lines = providers.flatMap(({ name, models }) =>
    models.map(({ id, price }) => {
      const current = name === session.provider.name && id === session.model.id;
      const cost = price
        ? `$${price.input} in, $${price.output} out per million tokens`
        : 'no published price';
      return `${current ? '*' : ' '} ${name} ${id}  ${cost}`;
    })
  );
  const { provider, model } = session;
  if (!provider.models.includes(model)) {
    lines.push(`* ${provider.name} ${model.id}  not on the list, unpriced`);
  }
  return lines.join('\n');
}

function switchModel(session: Session, args: string) {
  if (!args) return listModels(session);

  const [name, model, ...rest] = args.split(/\s+/);
  const provider = findProvider(name);
  if (!provider || rest.length > 0) {
    const names = providers.map((provider) => provider.name).join(' or ');
    throw new Error(`Usage: /model [provider] [model], with ${names}`);
  }
  session.use(provider, model);
  const unpriced = session.model.price ? '' : ' (unpriced)';
  return `Using ${provider.name} ${session.model.id}${unpriced}`;
}

function showCost(session: Session) {
  const { inputTokens, outputTokens, dollars, unpriced } = session.cost();
  const total = `${inputTokens} tokens in, ${outputTokens} out, $${dollars.toFixed(6)}`;
  return unpriced.length > 0
    ? `${total}, not counting unpriced models: ${unpriced.join(', ')}`
    : total;
}

function runCommand(session: Session, line: string) {
  const [, name, args] = /^\/(\S*)\s*(.*)$/.exec(line) ?? [];
  switch (name) {
    case 'model':
      return switchModel(session, args);
    case 'system':
      if (!args) return session.system;
      session.system = args;
      return 'System prompt replaced';
    case 'cost':
      return showCost(session);
    case 'help':
      return HELP;
    default:
      throw new Error(`Unknown command /${name}. Try /help`);
  }
}

function dim(text: string) {
  return process.stdout.isTTY ? `\x1b[2m${text}\x1b[22m` : text;
}

function describeCall({ name, input, result, failed }: ToolCall) {
  const call = `${name} ${JSON.stringify(input)}`;
  return failed ? `${call} failed: ${result}` : call;
}

/** Prints text as it streams, and anything else on a dimmed line of its own. */
function createPrinter() {
  let lineStart = true;
  const endLine = () => {
    if (!lineStart) process.stdout.write('\n');
    lineStart = true;
  };
  return {
    text(delta: string) {
      process.stdout.write(delta);
      if (delta) lineStart = delta.endsWith('\n');
    },
    note(line: string) {
      endLine();
      console.log(dim(line));
    },
    endLine,
  };
}

async function reply(session: Session, question: string) {
  const printer = createPrinter();
  try {
    await session.send(question, {
      text: printer.text,
      tool: (call) => printer.note(describeCall(call)),
    });
  } finally {
    printer.endLine();
  }
}

/** Runs the research chain, and keeps only its question and answer. */
async function runResearch(session: Session, question: string) {
  if (!question) throw new Error('Usage: /research <question>');
  const printer = createPrinter();
  const used = { input: 0, output: 0 };
  try {
    const answer = await research(question, session.provider, {
      step: printer.note,
      text: printer.text,
      spend(model, usage) {
        session.record(model, usage);
        used.input += usage.inputTokens;
        used.output += usage.outputTokens;
      },
    });
    session.messages.push(
      { role: 'user', content: question },
      { role: 'assistant', content: answer }
    );
    printer.note(`${used.input} tokens in, ${used.output} out`);
  } finally {
    printer.endLine();
  }
}

async function chat() {
  const flags = readFlags();
  const session = new Session({
    provider: findProvider(flags.provider)!,
    model: flags.model,
    system: SYSTEM_PROMPT,
    settings: {
      maxTokens: flags['max-tokens'],
      effort: flags.effort,
      temperature: flags.temperature,
      tools: createTools(),
    },
  });

  const interactive = process.stdin.isTTY;
  const lines = createInterface({
    input: process.stdin,
    output: interactive ? process.stdout : undefined,
    prompt: PROMPT,
  });
  let closed = false;
  lines.on('close', () => (closed = true));
  // Without this, Ctrl+C during a reply would wait for the reply to finish.
  lines.on('SIGINT', () => process.exit(130));

  const prompt = () => {
    // Ctrl+D during a reply closes the input, and prompting then would throw.
    if (interactive && !closed) lines.prompt();
  };

  prompt();
  for await (const input of lines) {
    const line = input.trim();
    if (line === '/exit') break;
    try {
      const researching = /^\/research(?:\s+(.*))?$/.exec(line);
      if (researching) {
        await runResearch(session, researching[1] ?? '');
      } else if (line.startsWith('/')) {
        console.log(runCommand(session, line));
      } else if (line) {
        await reply(session, line);
      }
    } catch (error) {
      console.error(`Error: ${errorText(error)}`);
    }
    prompt();
  }
  lines.close();
}

chat();
