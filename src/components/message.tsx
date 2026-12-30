import { memo } from 'react';
import { isTextUIPart, isToolUIPart, type UIMessage } from 'ai';
import { Markdown } from '@/components/markdown';
import { ToolCall } from '@/components/tool-call';

export interface MessageProps {
  message: UIMessage;
  /** Whether this message is still streaming. */
  active?: boolean;
}

/** Memoised, so that a streaming reply does not render the earlier ones again. */
export const Message = memo(function Message({
  message: { role, parts },
  active = false,
}: MessageProps) {
  if (role === 'user') {
    return (
      <div className="max-w-[80%] self-end rounded-2xl bg-muted px-4 py-2 wrap-anywhere whitespace-pre-wrap">
        {parts.filter(isTextUIPart).map(({ text }) => text)}
      </div>
    );
  }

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
    </div>
  );
});
