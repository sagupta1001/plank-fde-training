import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Container } from '@/components/container';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

export const metadata = {
  title: 'WorkBot | AI Assistant & Workflow Engine',
  description:
    'WorkBot is an AI assistant and workflow engine that helps operations, finance, and support teams work with company knowledge, policies, and business processes. It connects people with information and business systems through conversational interfaces.',
  openGraph: {
    title: 'WorkBot',
    description:
      'WorkBot is an AI assistant and workflow engine that helps operations, finance, and support teams work with company knowledge, policies, and business processes.',
    url: 'https://example.com', // Update with your production domain
    images: [
      {
        url: 'https://example.com/og-image.jpg', // Update with actual image
        alt: 'WorkBot Logo',
        width: 1200,
        height: 630,
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WorkBot',
    description:
      'WorkBot is an AI assistant and workflow engine that helps operations, finance, and support teams work with company knowledge, policies, and business processes.',
  },
};

const teams = [
  {
    name: 'Operations',
    description:
      'Answers policy questions and files requests from any channel.',
  },
  {
    name: 'Finance',
    description:
      'Explains invoices and expense rules, and tracks what needs approval.',
  },
  {
    name: 'Support',
    description:
      'Drafts replies from the knowledge base, with sources, for a person to send.',
  },
];

export default function Home() {
  return (
    <Container className="py-24">
      <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl sm:leading-none">
        An assistant for the teams that keep a company running
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">
        WorkBot answers questions, files requests and runs workflows for
        operations, finance and support teams, and for the customers they serve.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/chat" className={buttonVariants({ size: 'lg' })}>
          Open chat
          <ArrowRight data-icon="inline-end" />
        </Link>
        <Link
          href="/admin/settings"
          className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}
        >
          Open settings
        </Link>
        <Link
          href="/api/health"
          prefetch={false}
          className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}
        >
          Health check
        </Link>
      </div>
      <div className="mt-20 grid gap-4 md:grid-cols-3">
        {teams.map(({ name, description }) => (
          <Card key={name}>
            <CardHeader>
              <CardTitle>{name}</CardTitle>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
    </Container>
  );
}
