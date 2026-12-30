// @vitest-environment node
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { htmlToText, publicFetch, readPage, searchWeb } from './web';

const fakeFetch = vi.fn<typeof publicFetch>();
const options = { fetch: fakeFetch };

beforeEach(() => {
  fakeFetch.mockReset();
});

function html(body: BodyInit, headers: Record<string, string> = {}) {
  return new Response(body, {
    headers: { 'content-type': 'text/html; charset=utf-8', ...headers },
  });
}

function redirect(location: string) {
  return new Response(null, { status: 302, headers: { location } });
}

describe('readPage refuses', () => {
  it.each([
    'http://10.0.0.1/',
    'http://172.16.0.1/',
    'http://172.31.255.255/',
    'http://192.168.1.1/',
    'http://127.0.0.1:3000/',
    'http://127.1/',
    'http://2130706433/',
    'http://0x7f000001/',
    'http://0.0.0.0/',
    'http://100.64.0.1/',
    'http://100.127.255.255/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[fd00::1]/',
    'http://[fe80::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[2002:7f00:1::]/',
    'http://localhost:3000/',
    'http://LOCALHOST./',
    'http://app.localhost/',
    'http://metadata.google.internal/',
  ])('the private address %s', async (url) => {
    await expect(readPage(url, options)).rejects.toThrow('private address');
    expect(fakeFetch).not.toHaveBeenCalled();
  });

  it.each(['file:///etc/passwd', 'ftp://example.com/', 'data:text/html,hi'])(
    'the scheme of %s',
    async (url) => {
      await expect(readPage(url, options)).rejects.toThrow(
        'Only http and https'
      );
      expect(fakeFetch).not.toHaveBeenCalled();
    }
  );

  it('something that is not a URL', async () => {
    await expect(readPage('example.com', options)).rejects.toThrow(
      'not a full URL'
    );
  });

  it('a redirect to a private address', async () => {
    fakeFetch
      .mockResolvedValueOnce(redirect('https://example.org/next'))
      .mockResolvedValueOnce(redirect('http://169.254.169.254/'));

    await expect(readPage('https://example.com', options)).rejects.toThrow(
      '169.254.169.254 is a private address'
    );
    expect(fakeFetch).toHaveBeenCalledTimes(2);
  });

  it('endless redirects', async () => {
    fakeFetch.mockImplementation(async () => redirect('/again'));
    await expect(readPage('https://example.com', options)).rejects.toThrow(
      'more than 5 times'
    );
    expect(fakeFetch).toHaveBeenCalledTimes(6);
  });

  it.each([
    [new Response('no', { status: 404 }), 'answered 404'],
    [html('x', { 'content-type': 'application/pdf' }), 'is application/pdf'],
    [html('x', { 'content-encoding': 'gzip' }), 'compressed with gzip'],
    [html('<script>app()</script>'), 'no readable text'],
  ])('a response with nothing to read (%#)', async (response, message) => {
    fakeFetch.mockResolvedValueOnce(response);
    await expect(readPage('https://example.com', options)).rejects.toThrow(
      message
    );
  });
});

describe('readPage', () => {
  it.each([
    'http://172.32.0.1/',
    'http://100.128.0.1/',
    'http://[2606:4700::1111]/',
    'https://internal.example.com/',
  ])('allows the public address %s', async (url) => {
    fakeFetch.mockResolvedValueOnce(html('<p>Hi</p>'));
    expect((await readPage(url, options)).text).toBe('Hi');
  });

  it('follows a relative redirect and returns the final URL', async () => {
    fakeFetch
      .mockResolvedValueOnce(redirect('/b?c=1'))
      .mockResolvedValueOnce(html('<h1>Title</h1><p>Body</p>'));

    expect(await readPage('https://example.com/a', options)).toEqual({
      url: 'https://example.com/b?c=1',
      text: 'Title\nBody',
      truncated: false,
    });
  });

  it('returns plain text and JSON as they are', async () => {
    const body = '{\n  "a": "<b>"\n}';
    fakeFetch
      .mockResolvedValueOnce(Response.json(null))
      .mockResolvedValueOnce(
        html(body, { 'content-type': 'application/json' })
      );
    expect((await readPage('https://example.com', options)).text).toBe('null');
    expect((await readPage('https://example.com', options)).text).toBe(body);
  });

  it('decodes the charset that the page declares', async () => {
    fakeFetch.mockResolvedValueOnce(
      html(new Uint8Array([0x63, 0x61, 0x66, 0xe9]), {
        'content-type': 'text/plain; charset=iso-8859-1',
      })
    );
    expect((await readPage('https://example.com', options)).text).toBe('café');
  });

  it('stops after 512 KB of a body and cancels the rest', async () => {
    const chunk = new TextEncoder().encode(' '.repeat(64 * 1024));
    const cancel = vi.fn();
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(
          sent === 0 ? new TextEncoder().encode('<p>Start</p>') : chunk
        );
        sent += 1;
      },
      cancel,
    });
    fakeFetch.mockResolvedValueOnce(html(endless));

    expect(await readPage('https://example.com', options)).toMatchObject({
      text: 'Start',
      truncated: true,
    });
    expect(cancel).toHaveBeenCalledOnce();
    // 9 chunks pass the cap. The stream may queue one more.
    expect(sent).toBeLessThanOrEqual(10);
  });

  it('ignores what comes after the first 512 KB', async () => {
    const cap = 512 * 1024;
    const fits = 'end'.padStart(cap);
    fakeFetch
      .mockResolvedValueOnce(html(`${fits}`))
      .mockResolvedValueOnce(html(`start${' '.repeat(cap - 5)}late`));

    expect(await readPage('https://example.com', options)).toMatchObject({
      text: 'end',
      truncated: false,
    });
    expect(await readPage('https://example.com', options)).toMatchObject({
      text: 'start',
      truncated: true,
    });
  });

  it('returns at most 8,000 characters', async () => {
    fakeFetch.mockResolvedValueOnce(html(`<p>${'a'.repeat(8_001)}</p>`));
    const page = await readPage('https://example.com', options);
    expect(page.text).toHaveLength(8_000);
    expect(page.truncated).toBe(true);
  });
});

describe('publicFetch', () => {
  it('reads an address, but refuses a name that points to a private one', async () => {
    const server = createServer((_, response) => {
      response.writeHead(200, { 'content-type': 'text/plain' }).end('hello');
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;
    const init = { headers: {}, signal: AbortSignal.timeout(5_000) };
    try {
      const response = await publicFetch(
        new URL(`http://127.0.0.1:${port}`),
        init
      );
      expect(response.headers.get('content-type')).toBe('text/plain');
      expect(await response.text()).toBe('hello');

      // readPage refuses this name itself. Here it stands in for any other
      // name whose DNS record holds a private address.
      await expect(
        publicFetch(new URL(`http://localhost:${port}`), init)
      ).rejects.toThrow('private address');
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});

describe('htmlToText', () => {
  it('drops scripts, styles, comments and tags, and keeps blocks apart', () => {
    const page = `<!doctype html><html><head><title>Refunds</title>
      <style>p { color: red }</style></head>
      <body><script>if (a < b) document.write("</p>")</script>
      <!-- <p>hidden</p> -->
      <h1>Refund
        policy</h1><p title="a > b">Up to <b>$200</b>.<br>Then ask.</p>
      <ul><li>One</li><li>Two</li></ul>
      <table><tr><td>A</td><td>B</td></tr></table></body></html>`;

    expect(htmlToText(page)).toBe(
      'Refunds\nRefund policy\nUp to $200.\nThen ask.\nOne\nTwo\nA B'
    );
  });

  it('decodes entities once', () => {
    expect(htmlToText('a &lt; b &amp;lt; &#8364;&#x20AC; &nope; &rsquo;')).toBe(
      'a < b &lt; €€ &nope; ’'
    );
  });

  it('keeps a < that starts no tag, and drops an unfinished one', () => {
    expect(htmlToText('1 < 2 <a href="x')).toBe('1 < 2');
    expect(htmlToText('seen<script>never closed')).toBe('seen');
  });

  it.each(['<script>', '<script', '<!--', '<', '<i> ', '</', '<a b="'])(
    'stays fast on a page full of %j',
    (piece) => {
      const start = performance.now();
      htmlToText(piece.repeat((512 * 1024) / piece.length));
      expect(performance.now() - start).toBeLessThan(2_000);
    }
  );
});

describe('searchWeb', () => {
  const searchFetch = vi.fn<typeof fetch>();
  const search = (query: string) =>
    searchWeb(query, { apiKey: 'tvly-secret', fetch: searchFetch });

  beforeEach(() => {
    searchFetch.mockReset();
  });

  it('posts the query as JSON, and the key only in a header', async () => {
    searchFetch.mockResolvedValueOnce(Response.json({ results: [] }));
    await search('refunds & "returns"');

    expect(searchFetch).toHaveBeenCalledOnce();
    const [url, init] = searchFetch.mock.calls[0];
    expect(url).toBe('https://api.tavily.com/search');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: 'Bearer tvly-secret',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      query: 'refunds & "returns"',
      max_results: 5,
    });
  });

  it('returns the title, URL and snippet of each result', async () => {
    const result = { title: 'Q&A', url: 'https://example.com/?a=1&b=2' };
    searchFetch.mockResolvedValueOnce(
      Response.json({
        query: 'refunds',
        results: [{ ...result, content: 'All about refunds', score: 0.9 }],
      })
    );
    expect(await search('refunds')).toEqual([
      { ...result, snippet: 'All about refunds' },
    ]);
  });

  it('returns an empty list when nothing matches', async () => {
    searchFetch.mockResolvedValueOnce(Response.json({ results: [] }));
    expect(await search('zxqv')).toEqual([]);
  });

  it('reports an error status without the key', async () => {
    searchFetch.mockResolvedValueOnce(
      new Response('Slow down', { status: 429 })
    );
    const error = await search('x').catch((e: Error) => e);
    expect(String(error)).toContain('Tavily answered 429: Slow down');
    expect(String(error)).not.toContain('tvly-secret');
  });
});
