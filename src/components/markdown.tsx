import Link from 'next/link';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

const components: Components = {
  a: ({ href = '', children }) => <Link href={href}>{children}</Link>,
};

export interface MarkdownProps {
  children: string;
}

/** Renders Markdown, including tables, as prose. Raw HTML is not rendered. */
export function Markdown({ children }: MarkdownProps) {
  return (
    <div className="prose prose-neutral dark:prose-invert prose-headings:font-semibold prose-headings:tracking-tight">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
