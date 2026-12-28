import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Container } from '@/components/container';
import { Markdown } from '@/components/markdown';
import { PageTitle } from '@/components/page-title';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { getPolicy, listPolicies } from '@/lib/policies';

// Finishes rendering before responding, so unknown slugs get a real 404 status
// instead of a 200 with the not-found page streamed into it.
export const ensureStatic = 'navigation';

interface PolicyPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return (await listPolicies()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PolicyPageProps): Promise<Metadata> {
  const policy = await getPolicy((await params).slug);
  if (!policy) notFound();
  return { title: policy.title };
}

export default async function PolicyPage({ params }: PolicyPageProps) {
  const policy = await getPolicy((await params).slug);
  if (!policy) notFound();

  return (
    <Container className="py-16">
      <Link
        href="/policies"
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          '-ml-2'
        )}
      >
        <ArrowLeft data-icon="inline-start" />
        Policies
      </Link>
      <article className="mt-6">
        <p className="mb-2 text-sm text-muted-foreground">
          {policy.owner} · updated{' '}
          <time dateTime={policy.updated}>{policy.updated}</time>
        </p>
        <PageTitle>{policy.title}</PageTitle>
        <div className="mt-8">
          <Markdown>{policy.content}</Markdown>
        </div>
      </article>
    </Container>
  );
}
