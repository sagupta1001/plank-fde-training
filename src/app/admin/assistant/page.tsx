import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Conversations } from '@/components/conversations';
import { PageTitle } from '@/components/page-title';

export const metadata: Metadata = { title: 'Assistant' };

export default function AssistantPage() {
  return (
    <>
      <PageTitle>Assistant</PageTitle>
      {/* The limit keeps the whole panel in view on a short screen. */}
      <div className="mt-8 h-160 max-h-[80dvh] overflow-hidden rounded-xl border">
        <Suspense>
          <Conversations />
        </Suspense>
      </div>
    </>
  );
}
