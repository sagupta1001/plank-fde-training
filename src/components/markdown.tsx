import Link from 'next/link';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import 'highlight.js/styles/github-dark.css';
import { CodeBlock } from '@/components/code-block';

const components: Components = {
  a: ({ href = '', children }) => <Link href={href}>{children}</Link>,
  // A page that WorkBot reads could make it write an image whose address holds
  // the conversation, and loading that would send it to a stranger.
  img: ({ src, alt }) =>
    typeof src === 'string' && src ? <a href={src}>{alt || src}</a> : null,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
};

export interface MarkdownProps {
  children: string;
}

/**
 * Renders Markdown as prose, with tables and highlighted code. Raw HTML is not
 * rendered, and an image becomes a link to it.
 */
export function Markdown({ children }: MarkdownProps) {
  return (
    <div className="prose prose-neutral dark:prose-invert prose-headings:font-semibold prose-headings:tracking-tight">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
