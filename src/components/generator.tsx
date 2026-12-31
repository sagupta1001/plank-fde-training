'use client';

import { useState } from 'react';
import type { Spec } from '@json-render/core';
import { useUIStream } from '@json-render/react';
import { GeneratedUI } from '@/components/generated-ui';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { safeSpec } from '@/lib/safe-spec';

const EXAMPLES = [
  {
    label: 'An operations dashboard',
    prompt:
      'An operations dashboard: requests by status, by team and by priority, with the latest requests in a table',
  },
  {
    label: 'A form to log a vendor onboarding request for the finance team',
    prompt: 'A form to log a vendor onboarding request for the finance team',
  },
  {
    label: 'A timeline of the latest requests',
    prompt: 'A timeline of the latest requests',
  },
];

export function Generator() {
  const { spec, isStreaming, error, usage, rawLines, send, clear } =
    useUIStream({
      api: '/api/generate',
    });
  const [prompt, setPrompt] = useState('');
  /** Counts the pages, so that each new one starts with an empty state. */
  const [page, setPage] = useState(0);

  const drawn = Boolean(spec?.root && spec.elements[spec.root]);

  /** Builds a new page or, given the one on screen, edits it. */
  function generate(text: string, previousSpec?: Spec) {
    if (!text.trim() || isStreaming) return;
    setPrompt(text);
    if (!previousSpec) setPage(page + 1);
    void send(text, previousSpec && { previousSpec: safeSpec(previousSpec) });
  }

  function startOver() {
    clear();
    setPrompt('');
    setPage(0);
  }

  return (
    <div className="grid gap-8">
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          generate(prompt, drawn && spec ? spec : undefined);
        }}
      >
        <Textarea
          aria-label="Describe the page"
          placeholder={
            drawn
              ? 'Describe a change to this page'
              : 'Describe the page you need'
          }
          maxLength={2000}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={isStreaming || !prompt.trim()}>
            {isStreaming ? 'Generating...' : 'Generate'}
          </Button>
          {EXAMPLES.map((example) => (
            <Button
              key={example.label}
              variant="outline"
              size="sm"
              className="h-auto min-h-7 max-w-full rounded-full py-1 whitespace-normal"
              disabled={isStreaming}
              onClick={() => generate(example.prompt)}
            >
              {example.label}
            </Button>
          ))}
        </div>
        {drawn && !isStreaming && (
          <p className="text-sm text-muted-foreground">
            Generate now changes the page below.{' '}
            <Button variant="link" className="h-auto p-0" onClick={startOver}>
              Start a new page
            </Button>
          </p>
        )}
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {isStreaming && !drawn && (
        <p role="status" className="text-sm text-muted-foreground">
          Building the page...
        </p>
      )}
      {/* The stream cannot carry an error, so a failure is an empty page. */}
      {page > 0 && !isStreaming && !error && !drawn && (
        <p role="alert" className="text-sm text-destructive">
          No page came back. Please try again.
        </p>
      )}
      {!isStreaming && !error && drawn && rawLines.length === 0 && (
        <p role="alert" className="text-sm text-destructive">
          No change came back. Please try again.
        </p>
      )}
      {/* The route ends a complete reply with its usage. */}
      {!isStreaming && !error && drawn && rawLines.length > 0 && !usage && (
        <p role="alert" className="text-sm text-destructive">
          The page is incomplete, because the reply was cut off. Please try
          again.
        </p>
      )}

      <GeneratedUI key={page} spec={spec} streaming={isStreaming} />
    </div>
  );
}
