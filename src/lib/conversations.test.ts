import type { UIMessage } from 'ai';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getConversations,
  getServerConversations,
  saveConversations,
  subscribe,
  upsert,
} from './conversations';

const KEY = 'workbot.conversations';

const ask = (text: string): UIMessage => ({
  id: text,
  role: 'user',
  parts: [{ type: 'text', text }],
});

const conversation = (id: string) => ({ id, title: id, messages: [ask(id)] });

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('upsert', () => {
  it('titles a new conversation from its first question', () => {
    const [first] = upsert([], 'a', [ask(' What is\n 6 * 7? '), ask('Sure?')]);
    expect(first.title).toBe('What is 6 * 7?');
  });

  it('moves a conversation to the front and keeps its title', () => {
    const list = [conversation('a'), conversation('b')];
    const messages = [ask('changed')];
    expect(upsert(list, 'b', messages)).toEqual([
      { id: 'b', title: 'b', messages },
      list[0],
    ]);
  });
});

describe('the store', () => {
  it('returns what was saved, as the same array until it changes', () => {
    saveConversations([conversation('a')]);
    const first = getConversations();
    expect(first).toEqual([conversation('a')]);
    expect(getConversations()).toBe(first);

    saveConversations([conversation('b')]);
    expect(getConversations()).toEqual([conversation('b')]);
  });

  it.each(['{', '{}', '[{"id":"a"}]'])('ignores bad data: %s', (raw) => {
    localStorage.setItem(KEY, raw);
    expect(getConversations()).toEqual([]);
    expect(getConversations()).toBe(getConversations());
  });

  it('has a constant empty list on the server', () => {
    expect(getServerConversations()).toEqual([]);
    expect(getServerConversations()).toBe(getServerConversations());
  });

  it('tells subscribers about changes here and in other tabs', () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);
    saveConversations([]);
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    saveConversations([]);
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('drops the oldest conversations when storage is full', () => {
    const { setItem } = Storage.prototype;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value
    ) {
      if (JSON.parse(value).length > 1) throw new Error('QuotaExceededError');
      setItem.call(this, key, value);
    });
    saveConversations([conversation('new'), conversation('old')]);
    expect(getConversations()).toEqual([conversation('new')]);
  });
});
