import { getToolName, type DynamicToolUIPart, type ToolUIPart } from 'ai';
import { ChevronRight } from 'lucide-react';

type ToolPart = ToolUIPart | DynamicToolUIPart;

const LABELS: Record<ToolPart['state'], string> = {
  'input-streaming': 'Running',
  'input-available': 'Running',
  'approval-requested': 'Waiting for approval',
  'approval-responded': 'Running',
  'output-available': 'Done',
  'output-error': 'Failed',
  'output-denied': 'Denied',
};

function toText(value: unknown) {
  return typeof value === 'string'
    ? value
    : (JSON.stringify(value, null, 2) ?? '');
}

/** The values of the input on one line, without their names. */
function summarise(input: unknown) {
  const values =
    typeof input === 'object' && input !== null ? Object.values(input) : [];
  return values.map(toText).join(', ');
}

/** The result once there is one, and until then the input. */
function describe(part: ToolPart) {
  switch (part.state) {
    case 'output-available':
      return { title: 'Output', text: toText(part.output) };
    case 'output-error':
      return { title: 'Error', text: part.errorText };
    default:
      return { title: 'Input', text: toText(part.input) };
  }
}

export interface ToolCallProps {
  part: ToolPart;
  /** Whether the reply is still streaming. If not, a call without a result was stopped. */
  active: boolean;
}

export function ToolCall({ part, active }: ToolCallProps) {
  const label = LABELS[part.state];
  const running = label === 'Running';
  const stopped = running && !active;
  const { title, text } = describe(part);

  return (
    <details className="group rounded-lg border text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
        />
        <span className="font-medium">{getToolName(part)}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {summarise(part.input)}
        </span>
        <span
          className={
            part.state === 'output-error'
              ? 'text-destructive'
              : 'text-muted-foreground'
          }
        >
          {stopped ? 'Stopped' : label}
        </span>
      </summary>
      <div className="border-t px-3 py-2">
        <p className="text-xs text-muted-foreground">{title}</p>
        <pre className="mt-1 max-h-64 overflow-auto font-mono text-xs wrap-anywhere whitespace-pre-wrap">
          {text}
        </pre>
        {stopped && (
          <p className="mt-2 text-muted-foreground">
            The reply stopped before a result arrived, so this may still have
            been done.
          </p>
        )}
      </div>
    </details>
  );
}
