'use client';

import { use, useState, useSyncExternalStore } from 'react';
import { io } from 'next/cache';
import { Chat } from '@/components/chat';
import { Button } from '@/components/ui/button';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import {
  getConversations,
  getServerConversations,
  saveConversations,
  subscribe,
  upsert,
} from '@/lib/conversations';

/** The open chat, next to the conversations kept in this browser. */
export function Conversations() {
  // Keeps the id below out of the prerendered page, where all would share it.
  use(io());
  const [activeId, setActiveId] = useState(() => crypto.randomUUID() as string);
  const conversations = useSyncExternalStore(
    subscribe,
    getConversations,
    getServerConversations
  );
  const active = conversations.find(({ id }) => id === activeId);
  const startNew = () => setActiveId(crypto.randomUUID());

  return (
    // The layout follows the width of this container, not of the window, because
    // the admin console shows it in a narrower panel.
    <div className="@container h-full">
      <div className="flex h-full flex-col @2xl:flex-row">
        <nav
          aria-label="Conversations"
          className="hidden w-52 shrink-0 flex-col gap-3 border-r p-4 @2xl:flex @4xl:w-64"
        >
          <Button variant="outline" onClick={startNew}>
            New chat
          </Button>
          <ul className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-1 overflow-y-auto">
            {conversations.map(({ id, title }) => (
              <li key={id}>
                <Button
                  variant={id === activeId ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-current={id === activeId ? 'true' : undefined}
                  title={title}
                  onClick={() => setActiveId(id)}
                  className="w-full justify-start"
                >
                  <span className="truncate">{title}</span>
                </Button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex gap-2 border-b p-3 @2xl:hidden">
          <NativeSelect
            aria-label="Conversation"
            value={activeId}
            onChange={(event) => setActiveId(event.target.value)}
            className="min-w-0 flex-1"
          >
            {!active && (
              <NativeSelectOption value={activeId}>New chat</NativeSelectOption>
            )}
            {conversations.map(({ id, title }) => (
              <NativeSelectOption key={id} value={id}>
                {title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button variant="outline" onClick={startNew}>
            New chat
          </Button>
        </div>

        <Chat
          // Remounts for each conversation, so that one hook never holds two.
          key={activeId}
          id={activeId}
          initialMessages={active?.messages}
          onMessages={(messages) =>
            // Reads the list again, because another tab may have changed it.
            saveConversations(upsert(getConversations(), activeId, messages))
          }
        />
      </div>
    </div>
  );
}
