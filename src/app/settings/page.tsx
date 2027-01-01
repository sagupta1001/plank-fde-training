import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Container } from '@/components/container';
import { MemoryList } from '@/components/memory-list';
import { PageTitle } from '@/components/page-title';
import { listMemories } from '@/lib/memory';
import { visitorId } from '@/lib/visitor';

export const metadata: Metadata = {
  title: 'Settings',
  description: 'See what WorkBot remembers about you, and make it forget.',
};

async function Memories() {
  const visitor = await visitorId();
  return <MemoryList memories={visitor ? await listMemories(visitor) : []} />;
}

export default function SettingsPage() {
  return (
    <Container className="py-16">
      <PageTitle>Settings</PageTitle>
      <section aria-labelledby="memory" className="mt-10 max-w-2xl">
        <h2 id="memory" className="text-sm font-medium text-muted-foreground">
          Memory
        </h2>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">
          What WorkBot has learned about you from your conversations. It uses
          this to answer better, and forgets anything you ask it to.
        </p>
        <Suspense
          fallback={
            <p className="text-sm text-muted-foreground">Loading memories...</p>
          }
        >
          <Memories />
        </Suspense>
      </section>
    </Container>
  );
}
