import { act, fireEvent, render, screen } from '@testing-library/react';
import type { UIMessageChunk } from 'ai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Chat } from './chat';

/** A reply whose chunks the test sends one at a time. */
function fakeReply() {
  const encoder = new TextEncoder();
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start: (controller) => {
      stream = controller;
    },
  });
  return {
    response: new Response(body, {
      headers: { 'Content-Type': 'text/event-stream' },
    }),
    send: (...chunks: UIMessageChunk[]) =>
      act(async () => {
        for (const chunk of chunks) {
          stream.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
        }
      }),
    end: () => act(async () => stream.close()),
  };
}

const fetchMock = vi.fn<typeof fetch>();
const box = () => screen.getByRole('textbox', { name: 'Message' });

async function ask(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  await act(async () => {
    fireEvent.keyDown(box(), { key: 'Enter' });
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Chat', () => {
  it('shows the dot, the running call, its result, then the answer', async () => {
    const reply = fakeReply();
    fetchMock.mockResolvedValue(reply.response);
    render(<Chat id="c1" />);

    await ask('6 times 7?');
    expect(box()).toHaveValue('');
    expect(screen.getByText('6 times 7?')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();

    // Reasoning is not shown, so there is still nothing to read.
    await reply.send({ type: 'start' }, { type: 'reasoning-start', id: 'r' });
    expect(await screen.findByRole('button', { name: 'Stop' })).toBeVisible();
    expect(screen.getByRole('status')).toBeInTheDocument();

    const call = { toolCallId: '1', toolName: 'calculator' };
    await reply.send({
      type: 'tool-input-available',
      ...call,
      input: { expression: '6 * 7' },
    });
    expect(await screen.findByText('Running')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();

    await reply.send({
      type: 'tool-output-available',
      toolCallId: '1',
      output: '42',
    });
    expect(await screen.findByText('Done')).toBeInTheDocument();

    await reply.send(
      { type: 'text-start', id: 't' },
      { type: 'text-delta', id: 't', delta: 'It is **forty-two**.' },
      { type: 'text-end', id: 't' },
      { type: 'finish' }
    );
    await reply.end();
    expect(
      await screen.findByText('forty-two', { selector: 'strong' })
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Send' })).toBeVisible();
  });

  it('stops the reply', async () => {
    const reply = fakeReply();
    fetchMock.mockResolvedValue(reply.response);
    render(<Chat id="c1" />);
    await ask('Hi');
    await reply.send({ type: 'start' }, { type: 'text-start', id: 't' });

    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));

    expect(await screen.findByRole('button', { name: 'Send' })).toBeVisible();
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });

  it('starts from its messages, and reports them once per reply', async () => {
    const reply = fakeReply();
    fetchMock.mockResolvedValue(reply.response);
    const onMessages = vi.fn();
    render(
      <Chat
        id="c1"
        initialMessages={[
          { id: '1', role: 'user', parts: [{ type: 'text', text: 'Before' }] },
        ]}
        onMessages={onMessages}
      />
    );
    expect(screen.getByText('Before')).toBeInTheDocument();

    await ask('Now');
    await reply.send(
      { type: 'start' },
      { type: 'text-start', id: 't' },
      { type: 'text-delta', id: 't', delta: 'One ' },
      { type: 'text-delta', id: 't', delta: 'two' }
    );
    await screen.findByText('One two');
    expect(onMessages).not.toHaveBeenCalled();
    await reply.end();

    await vi.waitFor(() => expect(onMessages).toHaveBeenCalledOnce());
    expect(onMessages.mock.calls[0][0]).toHaveLength(3);
  });

  it('sends on Enter only, and never an empty message', async () => {
    render(<Chat id="c1" />);
    const press = (init: object) => fireEvent.keyDown(box(), init);

    // fireEvent returns false when the default action, a new line, was stopped.
    fireEvent.change(box(), { target: { value: 'Hi' } });
    expect(press({ key: 'Enter', shiftKey: true })).toBe(true);
    expect(press({ key: 'Enter', isComposing: true })).toBe(true);
    fireEvent.change(box(), { target: { value: '  ' } });
    expect(press({ key: 'Enter' })).toBe(false);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('offers to try again after a failure', async () => {
    fetchMock.mockImplementation(async () => new Response('', { status: 500 }));
    render(<Chat id="c1" />);
    await ask('Hi');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('follows the stream until the reader scrolls up', async () => {
    const reply = fakeReply();
    fetchMock.mockResolvedValue(reply.response);
    render(<Chat id="c1" />);
    const list = screen.getByRole('log');
    let height = 1_000;
    // jsdom has no layout, so the test plays its part.
    Object.defineProperties(list, {
      scrollHeight: { get: () => height },
      clientHeight: { value: 400 },
    });
    const scrollTo = (top: number) => {
      list.scrollTop = top;
      fireEvent.scroll(list);
    };
    const write = async (text: string) => {
      height += 100;
      await reply.send({ type: 'text-delta', id: 't', delta: text });
      await screen.findByText(new RegExp(text));
    };

    await ask('Hi');
    await reply.send({ type: 'start' }, { type: 'text-start', id: 't' });
    await write('one');
    expect(list.scrollTop).toBe(height);

    scrollTo(height - 400);
    scrollTo(height - 410);
    const top = list.scrollTop;
    await write('two');
    expect(list.scrollTop).toBe(top);

    scrollTo(height - 400);
    await write('three');
    expect(list.scrollTop).toBe(height);
  });
});
