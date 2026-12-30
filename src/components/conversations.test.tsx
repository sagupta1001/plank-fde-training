import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { UIMessage } from 'ai';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getConversations, saveConversations } from '@/lib/conversations';
import type { ChatProps } from './chat';
import { Conversations } from './conversations';

const messages = (text: string): UIMessage[] => [
  { id: text, role: 'user', parts: [{ type: 'text', text }] },
];

// Stands in for a chat, with a button that ends a reply.
vi.mock('./chat', () => ({
  Chat: ({ id, initialMessages = [], onMessages }: ChatProps) => (
    <div data-testid="chat" data-id={id}>
      {initialMessages.length} messages
      <button onClick={() => onMessages?.(messages('Hello'))}>Reply</button>
    </div>
  ),
}));

const chatId = () => screen.getByTestId('chat').dataset.id;
const sidebar = () =>
  within(screen.getByRole('navigation', { name: 'Conversations' }));
const show = () => act(async () => render(<Conversations />));

afterEach(() => {
  localStorage.clear();
});

describe('Conversations', () => {
  it('lists a conversation once it has a reply, and then starts another', async () => {
    await show();
    const first = chatId();
    expect(sidebar().queryByRole('listitem')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    expect(chatId()).toBe(first);
    expect(getConversations()).toMatchObject([{ id: first, title: 'Hello' }]);
    expect(sidebar().getByRole('button', { name: 'Hello' })).toHaveAttribute(
      'aria-current',
      'true'
    );

    fireEvent.click(sidebar().getByRole('button', { name: 'New chat' }));
    expect(chatId()).not.toBe(first);
    expect(screen.getByTestId('chat')).toHaveTextContent('0 messages');
  });

  it('opens a stored conversation from the sidebar or the select', async () => {
    saveConversations([
      { id: 'a', title: 'First', messages: messages('First') },
      { id: 'b', title: 'Second', messages: messages('Second') },
    ]);
    await show();
    const select = screen.getByRole('combobox', { name: 'Conversation' });
    expect(select).toHaveDisplayValue('New chat');

    fireEvent.click(sidebar().getByRole('button', { name: 'Second' }));
    expect(chatId()).toBe('b');
    expect(screen.getByTestId('chat')).toHaveTextContent('1 messages');
    expect(select).toHaveDisplayValue('Second');

    fireEvent.change(select, { target: { value: 'a' } });
    expect(chatId()).toBe('a');
  });
});
