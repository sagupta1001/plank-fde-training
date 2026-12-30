import type { UIMessage } from 'ai';
import { z } from 'zod';

const STORAGE_KEY = 'workbot.conversations';
const MAX_TITLE_LENGTH = 80;

/** Checks only what the page needs, because the API checks every message. */
const ConversationsSchema = z.array(
  z.object({
    id: z.string().min(1),
    title: z.string(),
    messages: z.array(
      z.looseObject({
        id: z.string(),
        role: z.enum(['user', 'assistant']),
        parts: z.array(z.looseObject({ type: z.string() })),
      })
    ),
  })
);

export type Conversation = {
  id: string;
  title: string;
  messages: UIMessage[];
};

const EMPTY: Conversation[] = [];

const listeners = new Set<() => void>();

/** The last list that was parsed, with the string it came from. */
let cache: { raw: string | null; conversations: Conversation[] } = {
  raw: null,
  conversations: EMPTY,
};

/** Calls the listener after a change in this tab or in another one. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function readStorage() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    // The browser can be set to refuse storage.
    return null;
  }
}

function parse(raw: string | null): Conversation[] {
  if (!raw) return EMPTY;
  try {
    return ConversationsSchema.parse(JSON.parse(raw)) as Conversation[];
  } catch {
    return EMPTY;
  }
}

/**
 * The stored conversations, latest first. Unchanged data returns the same
 * array, which useSyncExternalStore needs in order not to render forever.
 */
export function getConversations(): Conversation[] {
  const raw = readStorage();
  if (raw !== cache.raw) cache = { raw, conversations: parse(raw) };
  return cache.conversations;
}

/** The server has no storage, so its list is always empty. */
export function getServerConversations(): Conversation[] {
  return EMPTY;
}

/** Stores the list. When it is too large, the oldest conversations go first. */
export function saveConversations(conversations: Conversation[]): void {
  for (let count = conversations.length; count >= 0; count -= 1) {
    // Even the latest one does not fit, so what is stored stays as it is.
    if (count === 0 && conversations.length > 0) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(conversations.slice(0, count))
      );
      break;
    } catch {
      // Tries again with one fewer.
    }
  }
  for (const listener of listeners) listener();
}

function titleFrom(messages: UIMessage[]) {
  const question = messages.find(({ role }) => role === 'user');
  const text = question?.parts
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text?.slice(0, MAX_TITLE_LENGTH) || 'New chat';
}

/**
 * Returns the list with this conversation at the front, added or updated. Its
 * title comes from the first question, and stays the same after that.
 */
export function upsert(
  conversations: Conversation[],
  id: string,
  messages: UIMessage[]
): Conversation[] {
  const existing = conversations.find((each) => each.id === id);
  return [
    { id, title: existing?.title ?? titleFrom(messages), messages },
    ...conversations.filter((each) => each !== existing),
  ];
}
