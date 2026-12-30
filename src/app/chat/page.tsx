import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Conversations } from '@/components/conversations';

export const metadata: Metadata = { title: 'Chat' };

export default function ChatPage() {
  return (
    // Fills the window below the header, so that only the messages scroll.
    <div className="h-[calc(100dvh-3.5rem-1px)]">
      <h1 className="sr-only">Chat</h1>
      <Suspense>
        <Conversations />
      </Suspense>
    </div>
  );
}
