'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const COPIED_MS = 2_000;

export type CodeBlockProps = React.ComponentProps<'pre'>;

/** A block of code, with a button that copies it without its markup. */
export function CodeBlock({ className, ...props }: CodeBlockProps) {
  const pre = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(pre.current?.textContent ?? '');
      setCopied(true);
    } catch {
      // The browser refused. The label stays "Copy code", so nothing is claimed.
    }
  }

  return (
    <div className="relative">
      {/* The theme styles code outside any layer, so only ! can override it. */}
      <pre
        ref={pre}
        className={cn(
          'pr-12 [&_code.hljs]:bg-transparent! [&_code.hljs]:p-0!',
          className
        )}
        {...props}
      />
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={copy}
        aria-label={copied ? 'Copied' : 'Copy code'}
        className="absolute top-2 right-2 text-neutral-300 hover:bg-white/10 hover:text-white"
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}
