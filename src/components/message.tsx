import { memo } from 'react';
import { isTextUIPart, isToolUIPart, type UIMessage } from 'ai';
import { Markdown } from '@/components/markdown';
import { ToolCall } from '@/components/tool-call';
import { finishReason } from '@/lib/chat-history';

/** Says so when a reply ended without a full answer. */
function noticeFor({ metadata, parts }: UIMessage) {
  const reason = finishReason(metadata);
  if (reason === 'length') {
    return 'This reply was cut off by a limit, so anything it was about to do was not done.';
  }
  if (reason === 'content-filter') return 'WorkBot declined to answer this.';
  const answered = parts.some((part) => isTextUIPart(part) && part.text.trim());
  return reason && !answered
    ? 'WorkBot finished without an answer. Try asking in another way.'
    : undefined;
}

export interface MessageProps {
  message: UIMessage;
  /** Whether this message is still streaming. */
  active?: boolean;
}

/** Memoised, so that a streaming reply does not render the earlier ones again. */
export const Message = memo(function Message({
  message,
  active = false,
}: MessageProps) {
  const { role, parts } = message;
  if (role === 'user') {
    return (
      <div className="max-w-[80%] self-end rounded-2xl bg-muted px-4 py-2 wrap-anywhere whitespace-pre-wrap">
        {parts.filter(isTextUIPart).map(({ text }) => text)}
      </div>
    );
  }

  const notice = active ? undefined : noticeFor(message);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {parts.map((part, index) => {
        if (isTextUIPart(part)) {
          return <Markdown key={index}>{part.text}</Markdown>;
        }
        if (isToolUIPart(part)) {
          return <ToolCall key={part.toolCallId} part={part} active={active} />;
        }
        return null;
      })}
      {notice && <p className="text-sm text-muted-foreground">{notice}</p>}
    </div>
  );
});
