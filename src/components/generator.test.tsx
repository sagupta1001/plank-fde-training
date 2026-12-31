import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Generator } from './generator';

afterEach(() => vi.unstubAllGlobals());

/** Answers the next request with a stream that the test writes to. */
function stubStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start: (each) => void (controller = each),
  });
  const fetch = vi.fn(async (...args: [string, RequestInit]) => {
    void args;
    return new Response(body);
  });
  vi.stubGlobal('fetch', fetch);
  const patch = (path: string, value: unknown) =>
    act(async () =>
      controller.enqueue(
        new TextEncoder().encode(
          `${JSON.stringify({ op: 'add', path, value })}\n`
        )
      )
    );
  /** Ends the reply, with the last line that marks it as complete. */
  const close = () =>
    act(async () => {
      controller.enqueue(new TextEncoder().encode('{"__meta":"usage"}\n'));
      controller.close();
    });
  const cutOff = () => act(async () => controller.close());
  return { fetch, patch, close, cutOff };
}

const clickExample = () =>
  fireEvent.click(
    screen.getByRole('button', { name: 'An operations dashboard' })
  );

describe('Generator', () => {
  it('draws the counts of the dashboard example while it streams', async () => {
    const { fetch, patch, close } = stubStream();
    render(<Generator />);
    clickExample();

    expect(JSON.parse(String(fetch.mock.calls[0][1].body)).prompt).toMatch(
      /^An operations dashboard: /
    );
    expect(screen.getByRole('status')).toHaveTextContent('Building the page');

    await patch('/root', 'page');
    await patch('/elements/page', {
      type: 'Page',
      props: { title: 'Operations', description: null },
      children: ['total'],
    });
    await patch('/elements/total', {
      type: 'Metric',
      props: { label: 'Total', value: 17, detail: null },
      children: [],
    });
    expect(await screen.findByText('17')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Generating...' })
    ).toBeDisabled();

    await close();
    expect(
      await screen.findByRole('button', { name: 'Generate' })
    ).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says when no page came back', async () => {
    const { close } = stubStream();
    render(<Generator />);
    clickExample();
    await close();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No page came back'
    );
  });

  it('shows why a request was refused', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ error: 'Try again later.' }, { status: 429 })
    );
    render(<Generator />);
    clickExample();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Try again later.'
    );
  });

  describe('with a page on screen', () => {
    const type = (value: string) =>
      fireEvent.change(screen.getByLabelText('Describe the page'), {
        target: { value },
      });
    const generate = () =>
      fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    const sent = (fetch: ReturnType<typeof stubStream>['fetch']) =>
      JSON.parse(String(fetch.mock.calls[0][1].body));

    async function drawPage() {
      const { patch, close } = stubStream();
      render(<Generator />);
      clickExample();
      await patch('/root', 'note');
      await patch('/elements/note', {
        type: 'Text',
        props: { text: 'First', tone: null },
        children: [],
      });
      await close();
      await screen.findByText('First');
    }

    it('sends a follow-up with the current page, and edits it', async () => {
      await drawPage();
      const { fetch, patch, close } = stubStream();
      type('Change the note');
      generate();
      expect(sent(fetch)).toMatchObject({
        prompt: 'Change the note',
        currentSpec: {
          root: 'note',
          elements: { note: { props: { text: 'First' } } },
        },
      });
      expect(screen.getByText('First')).toBeVisible();

      await patch('/elements/note/props/text', 'Second');
      await close();
      expect(await screen.findByText('Second')).toBeVisible();
    });

    it('says when the reply was cut off', async () => {
      await drawPage();
      const { patch, cutOff } = stubStream();
      type('Change the note');
      generate();
      await patch('/elements/note/props/text', 'Second');
      await cutOff();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The page is incomplete'
      );
    });

    it('says when an edit changed nothing, and keeps the page', async () => {
      await drawPage();
      const { close } = stubStream();
      type('Change the note');
      generate();
      await close();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'No change came back'
      );
      expect(screen.getByText('First')).toBeVisible();
    });

    it.each([
      ['an example', clickExample],
      [
        'a prompt after starting over',
        () => {
          fireEvent.click(
            screen.getByRole('button', { name: 'Start a new page' })
          );
          type('Something else');
          generate();
        },
      ],
    ])('builds a new page for %s', async (_, ask) => {
      await drawPage();
      const { fetch, close } = stubStream();
      ask();
      expect(sent(fetch).currentSpec).toEqual({ root: '', elements: {} });
      expect(screen.queryByText('First')).toBeNull();
      await close();
    });
  });
});
