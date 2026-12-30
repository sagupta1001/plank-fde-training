import { CUT_OFF } from './session';

type Part = { type: string; [key: string]: unknown };

type StoredMessage = { role: string; parts?: Part[]; metadata?: unknown };

const STOPPED =
  'The reply was stopped before this result arrived, so the call may or may not have finished.';

const isTool = ({ type }: Part) =>
  type === 'dynamic-tool' || type.startsWith('tool-');

/** Why a reply ended, which the chat route adds to it as metadata. */
export function finishReason(metadata: unknown): string | undefined {
  if (typeof metadata !== 'object' || metadata === null) return undefined;
  const reason = 'finishReason' in metadata && metadata.finishReason;
  return typeof reason === 'string' ? reason : undefined;
}

function settleParts(parts: Part[]): Part[] {
  const settled = parts.flatMap((part): Part[] => {
    if (!isTool(part) || String(part.state).startsWith('output-')) {
      return [part];
    }
    // Its input never arrived in full, so it cannot have run.
    if (part.state === 'input-streaming') return [];
    return [{ ...part, state: 'output-error', errorText: STOPPED }];
  });
  // A reply must not end in reasoning, which providers can refuse.
  const end = settled.findLastIndex(
    (part) => isTool(part) || (part.type === 'text' && part.text !== '')
  );
  return settled.slice(0, end + 1);
}

/**
 * Makes a history that holds stopped or cut-off replies safe to send. The model
 * is told what it may have done, so that it does not do it twice.
 */
export function settle<Message extends StoredMessage>(
  messages: Message[]
): Message[] {
  return messages.flatMap((message) => {
    if (message.role !== 'assistant' || !message.parts) return [message];
    const parts = settleParts(message.parts);
    if (parts.length === 0) return [];
    if (finishReason(message.metadata) === 'length') {
      parts.push({ type: 'text', text: CUT_OFF });
    }
    return [{ ...message, parts }];
  });
}
