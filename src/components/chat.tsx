'use client';

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useChat } from '@ai-sdk/react';
import { isTextUIPart, isToolUIPart, type UIMessage } from 'ai';
import { LIMIT_ERROR, TOO_LONG_ERROR } from '@/app/api/chat/types';
import { Message } from '@/components/message';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/** How close to the end, in pixels, counts as being at the bottom. */
const BOTTOM_MARGIN = 32;

/** Limits how often a fast stream renders, in milliseconds. */
const THROTTLE_MS = 50;

function hasContent({ parts }: UIMessage) {
  return parts.some(
    (part) => isToolUIPart(part) || (isTextUIPart(part) && part.text !== '')
  );
}

/** Keeps a list scrolled to its end, until the reader scrolls up. */
function useFollow(...changes: unknown[]) {
  const list = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const lastTop = useRef(0);

  useLayoutEffect(() => {
    if (list.current && following.current) {
      list.current.scrollTop = list.current.scrollHeight;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, changes);

  function onScroll() {
    if (!list.current) return;
    const { scrollTop, scrollHeight, clientHeight } = list.current;
    const distance = scrollHeight - scrollTop - clientHeight;
    // Any move up counts, or the stream would undo a slow scroll as it starts.
    // Content that shrinks also moves the list up, but leaves it at the end.
    if (scrollTop < lastTop.current && distance > 1) following.current = false;
    else if (distance <= BOTTOM_MARGIN) following.current = true;
    lastTop.current = scrollTop;
  }

  function follow() {
    following.current = true;
  }

  return { list, onScroll, follow };
}

export interface ChatProps {
  id: string;
  /** The stored messages. A later change replaces the open ones, unless busy. */
  storedMessages?: UIMessage[];
  /**
   * Gets every message when one is sent, and again when its reply ends, whether
   * finished, stopped or failed, or when the page closes during it.
   */
  onMessages?: (messages: UIMessage[]) => void;
}

export function Chat({ id, storedMessages, onMessages }: ChatProps) {
  const {
    messages,
    setMessages,
    sendMessage,
    regenerate,
    stop,
    status,
    error,
  } = useChat({
    id,
    messages: storedMessages,
    // Unlike an effect, this also runs when a reply is stopped by leaving it.
    onFinish: ({ messages }) => onMessages?.(messages),
    throttle: THROTTLE_MS,
  });
  const [input, setInput] = useState('');
  const { list, onScroll, follow } = useFollow(messages, status);

  const streaming = status === 'streaming';
  const busy = streaming || status === 'submitted';
  const last = messages.at(-1);
  // A reply can start with parts that are not shown, such as reasoning.
  const pending =
    busy && !(last && last.role === 'assistant' && hasContent(last));

  const save = useEffectEvent(() => onMessages?.(messages));
  useEffect(() => {
    if (status === 'submitted') save();
  }, [status]);

  const saveOnLeave = useEffectEvent(() => {
    if (busy) save();
  });
  useEffect(() => {
    const listener = () => saveOnLeave();
    window.addEventListener('pagehide', listener);
    return () => window.removeEventListener('pagehide', listener);
  }, []);

  // Another tab can add to this conversation. Without its messages, the next
  // save here would delete them.
  const refresh = useEffectEvent((stored: UIMessage[]) => {
    if (!busy) setMessages(stored);
  });
  useEffect(() => {
    if (storedMessages) refresh(storedMessages);
  }, [storedMessages]);

  /** Asks again, but keeps the tool calls that already ran. */
  function retry() {
    const lastCall =
      last?.role === 'assistant'
        ? last.parts.findLastIndex(
            (part) => isToolUIPart(part) && part.state !== 'input-streaming'
          )
        : -1;
    if (!last || lastCall === -1) return regenerate();
    setMessages([
      ...messages.slice(0, -1),
      { ...last, parts: last.parts.slice(0, lastCall + 1) },
    ]);
    // Without a message, this continues the last reply.
    return sendMessage();
  }

  function send() {
    const text = input.trim();
    if (!text || busy) return;
    follow();
    setInput('');
    sendMessage({ text });
  }

  function onKeyDown(event: React.KeyboardEvent) {
    // While composing, such as in Japanese, Enter accepts the suggestion. Safari
    // marks that key only with the code 229.
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    ) {
      return;
    }
    event.preventDefault();
    send();
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        ref={list}
        onScroll={onScroll}
        role="log"
        aria-label="Conversation"
        aria-busy={busy}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
          {messages.map((message) => (
            <Message
              key={message.id}
              message={message}
              active={busy && message === last}
            />
          ))}
          {pending && (
            <div
              role="status"
              aria-label="Waiting for a reply"
              className="size-2.5 animate-pulse rounded-full bg-foreground"
            />
          )}
          {error && (
            <div role="alert" className="flex items-center gap-3 text-sm">
              <p className="text-destructive">
                {[LIMIT_ERROR, TOO_LONG_ERROR].find((text) =>
                  error.message.includes(text)
                ) ?? 'Something went wrong, so the reply may be incomplete.'}
              </p>
              <Button variant="outline" size="sm" onClick={() => retry()}>
                Try again
              </Button>
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        className="border-t"
      >
        <div className="mx-auto flex max-w-2xl items-end gap-3 p-4">
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            aria-label="Message"
            placeholder="Message WorkBot"
            className="max-h-48 min-h-9 resize-none"
          />
          {streaming ? (
            <Button
              key="stop"
              size="lg"
              variant="outline"
              onClick={() => stop()}
            >
              Stop
            </Button>
          ) : (
            <Button
              key="send"
              type="submit"
              size="lg"
              disabled={busy || !input.trim()}
            >
              Send
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
