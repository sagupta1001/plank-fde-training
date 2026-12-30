import { lookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebStream } from 'node:stream/web';
import { z } from 'zod';

const MAX_BYTES = 512 * 1024;
const MAX_CHARACTERS = 8_000;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 15_000;
const SEARCH_URL = 'https://api.tavily.com/search';
const SEARCH_RESULTS = 5;

type Fetch = (
  url: URL,
  init: { headers: Record<string, string>; signal: AbortSignal }
) => Promise<Response>;

export type Page = {
  /** Where the page was found, after any redirects. */
  url: string;
  text: string;
  /** True when the page had more than `text` holds. */
  truncated: boolean;
};

export type SearchResult = { title: string; url: string; snippet: string };

const reservedIPv4 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // shared by carriers, and used inside some clouds
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local, where cloud metadata services answer
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  reservedIPv4.addSubnet(network, prefix, 'ipv4');
}

// Every public IPv6 address is in 2000::/3. That leaves out loopback, private
// and link-local ones, and IPv4 addresses written as IPv6.
const publicIPv6 = new BlockList();
publicIPv6.addSubnet('2000::', 3, 'ipv6');
// Teredo and 6to4 carry an IPv4 address inside, which could be a private one.
const tunnelIPv6 = new BlockList();
tunnelIPv6.addSubnet('2001::', 32, 'ipv6');
tunnelIPv6.addSubnet('2002::', 16, 'ipv6');

function isPublicAddress(address: string): boolean {
  return isIP(address) === 6
    ? publicIPv6.check(address, 'ipv6') && !tunnelIPv6.check(address, 'ipv6')
    : !reservedIPv4.check(address, 'ipv4');
}

function refusal(host: string): Error {
  return new Error(`${host} is a private address, so it cannot be read`);
}

/** Refuses a URL by what it says. publicLookup checks what a name points to. */
function checkUrl(url: URL): void {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(
      `Only http and https pages can be read, not ${url.protocol}`
    );
  }
  // URL has already turned forms such as 127.1 and 0x7f000001 into 127.0.0.1.
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const refused = isIP(host)
    ? !isPublicAddress(host)
    : /(^|\.)(localhost|internal)$/.test(host);
  if (refused) throw refusal(host);
}

/**
 * A DNS lookup that refuses names pointing to private addresses. The connection
 * uses the very addresses checked here, so a name cannot change in between.
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '');
    if (!addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(refusal(hostname), '');
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/**
 * Fetches one URL without following redirects. Node's own fetch has no lookup
 * option. A URL that holds an IP address needs no lookup, so check it first.
 */
export const publicFetch: Fetch = (url, { headers, signal }) =>
  new Promise((resolve, reject) => {
    const { get } = url.protocol === 'https:' ? https : http;
    get(url, { headers, signal, lookup: publicLookup }, (message) => {
      const status = message.statusCode ?? 0;
      const hasBody = ![204, 205, 304].includes(status);
      if (!hasBody) message.resume();
      try {
        const body = hasBody
          ? (Readable.toWeb(message) as NodeWebStream as ReadableStream)
          : null;
        const received = Object.entries(message.headersDistinct).flatMap(
          ([name, values = []]) =>
            values.map((value): [string, string] => [name, value])
        );
        resolve(new Response(body, { status, headers: received }));
      } catch (error) {
        message.destroy();
        reject(error);
      }
    }).on('error', reject);
  });

/** Follows redirects by hand, so that every hop is checked. */
async function fetchPage(
  start: string,
  request: Fetch
): Promise<{ url: URL; response: Response }> {
  if (!URL.canParse(start)) {
    throw new Error(
      `"${start}" is not a full URL, such as https://example.com`
    );
  }
  let url = new URL(start);
  // One limit for the whole read, however many hops it takes.
  const signal = AbortSignal.timeout(TIMEOUT_MS);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    checkUrl(url);
    const response = await request(url, {
      headers: {
        Accept: 'text/html, text/plain;q=0.9, */*;q=0.1',
        'Accept-Encoding': 'identity',
        'User-Agent': 'WorkBot/1.0',
      },
      signal,
    });
    const location = response.headers.get('location');
    if (![301, 302, 303, 307, 308].includes(response.status) || !location) {
      return { url, response };
    }
    await response.body?.cancel();
    if (!URL.canParse(location, url)) {
      throw new Error(`${url.host} redirected to an invalid URL`);
    }
    url = new URL(location, url);
  }
  throw new Error(`The page redirected more than ${MAX_REDIRECTS} times`);
}

/** Reads up to MAX_BYTES of a body, and cancels the rest. */
async function readBody(
  response: Response
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  while (reader && size <= MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  const truncated = size > MAX_BYTES;
  if (truncated) await reader?.cancel();
  return { bytes: Buffer.concat(chunks).subarray(0, MAX_BYTES), truncated };
}

function decoderFor(contentType: string): TextDecoder {
  const charset = /charset="?([^\s;"]+)/i.exec(contentType)?.[1];
  try {
    return new TextDecoder(charset);
  } catch {
    return new TextDecoder();
  }
}

/** Reads a public web page as plain text. */
export async function readPage(
  address: string,
  { fetch: request = publicFetch }: { fetch?: Fetch } = {}
): Promise<Page> {
  const { url, response } = await fetchPage(address, request);
  const contentType = response.headers.get('content-type') ?? 'text/html';
  const encoding = response.headers.get('content-encoding') ?? 'identity';

  let problem: string | undefined;
  if (!response.ok) problem = `answered ${response.status}`;
  else if (
    !/^(text\/|application\/([\w.+-]+\+)?(json|xml)\b)/i.test(contentType)
  )
    problem = `is ${contentType}, not text`;
  else if (encoding !== 'identity') problem = `is compressed with ${encoding}`;
  if (problem) {
    await response.body?.cancel();
    throw new Error(`${url} ${problem}, so it cannot be read`);
  }

  const { bytes, truncated } = await readBody(response);
  // stream: true leaves out a character that the byte cap cut in half.
  const body = decoderFor(contentType).decode(bytes, { stream: truncated });
  const text = /html/i.test(contentType) ? htmlToText(body) : body.trim();
  if (!text) {
    throw new Error(`${url} has no readable text. It may need JavaScript.`);
  }
  return {
    url: url.href,
    // Half of a surrogate pair at the cut would make the text invalid.
    text: text.slice(0, MAX_CHARACTERS).toWellFormed(),
    truncated: truncated || text.length > MAX_CHARACTERS,
  };
}

const BLOCK_TAGS = new Set(
  (
    'address article aside blockquote body br dd details div dl dt fieldset ' +
    'figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hr legend li ' +
    'main nav ol option p pre section summary table tbody tfoot thead title ' +
    'tr ul'
  ).split(' ')
);

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,6}));/gi,
    (entity, decimal?: string, hex?: string, name?: string) => {
      if (name) return ENTITIES[name] ?? entity;
      const code = decimal ? Number(decimal) : parseInt(hex ?? '', 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }
  );
}

/** The index of the > that ends a tag, past any > in a quoted attribute. */
function findTagEnd(html: string, from: number): number {
  let quote = '';
  let previous = '';
  for (let index = from; index < html.length; index += 1) {
    const character = html[index];
    if (quote) {
      if (character === quote) quote = '';
    } else if (character === '>') {
      return index;
    } else if (previous === '=' && /["']/.test(character)) {
      quote = character;
    }
    if (character.trim()) previous = character;
  }
  return -1;
}

/**
 * Drops scripts, styles, comments and tags, and puts each block on its own line.
 * It goes through the page once, because a hostile page can make a regular
 * expression over the whole of it take minutes.
 */
export function htmlToText(html: string): string {
  const parts: string[] = [];
  const addText = (text: string) =>
    parts.push(decodeEntities(text.replace(/\s+/g, ' ')));
  let position = 0;

  while (position < html.length) {
    const start = html.indexOf('<', position);
    if (start === -1) {
      addText(html.slice(position));
      break;
    }
    addText(html.slice(position, start));

    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4);
      if (end === -1) break;
      position = end + 3;
      continue;
    }
    const tag = /^<(?:(\/?)([a-z][a-z\d:-]*)|[!?/])/i.exec(
      html.slice(start, start + 40)
    );
    if (!tag) {
      // A < that starts no tag, as in "a < b".
      parts.push('<');
      position = start + 1;
      continue;
    }
    const end = findTagEnd(html, start + tag[0].length);
    if (end === -1) break;
    position = end + 1;

    const name = tag[2]?.toLowerCase() ?? '';
    if (!tag[1] && (name === 'script' || name === 'style')) {
      const close = new RegExp(`</${name}(?=[\\s/>])`, 'gi');
      close.lastIndex = position;
      const match = close.exec(html);
      if (!match) break;
      position = match.index;
    } else if (BLOCK_TAGS.has(name)) {
      parts.push('\n');
    } else if (name === 'td' || name === 'th') {
      parts.push(' ');
    }
  }

  return parts
    .join('')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

const SearchResponse = z.object({
  results: z.array(
    z.object({ title: z.string(), url: z.string(), content: z.string() })
  ),
});

/** Searches the web with Tavily. */
export async function searchWeb(
  query: string,
  { apiKey, fetch: request = fetch }: { apiKey: string; fetch?: typeof fetch }
): Promise<SearchResult[]> {
  const response = await request(SEARCH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, max_results: SEARCH_RESULTS }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    const reason = (await response.text()).slice(0, 500);
    throw new Error(`Tavily answered ${response.status}: ${reason}`);
  }
  const { results } = SearchResponse.parse(await response.json());
  return results.map(({ title, url, content }) => ({
    title,
    url,
    snippet: content,
  }));
}
