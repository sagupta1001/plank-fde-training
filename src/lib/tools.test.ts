import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { z } from 'zod';
import { query } from './db';
import { createLinks, type Links } from './links';
import { createTools, runTool, tool } from './tools';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Parses the input and runs the tool, as the tool loop does. */
async function call(
  name: string,
  input: unknown,
  tavilyKey?: string,
  links?: Links
) {
  const found = createTools({ tavilyKey, links }).find(
    (each) => each.name === name
  );
  if (!found) throw new Error(`No tool called ${name}`);
  return found.run(found.input.parse(input));
}

describe('tool', () => {
  it('types the input of run from the schema', () => {
    tool({
      name: 'example',
      description: '',
      input: z.object({ count: z.number() }),
      run: async (input) => {
        expectTypeOf(input).toEqualTypeOf<{ count: number }>();
        return '';
      },
    });
  });
});

describe('createTools', () => {
  it('has web_search only with a Tavily key', () => {
    const names = (key: string) =>
      createTools({ tavilyKey: key }).map(({ name }) => name);
    expect(names('')).toEqual(['calculator', 'read_url', 'save_note']);
    expect(names('key')).toEqual([
      'calculator',
      'read_url',
      'save_note',
      'web_search',
    ]);
  });

  it('has save_note only when there is a database to write to', () => {
    const names = createTools({ notes: false }).map(({ name }) => name);
    expect(names).not.toContain('save_note');
  });

  it('describes every input, and requires it', () => {
    for (const { input } of createTools({ tavilyKey: 'key' })) {
      const { type, properties = {}, required } = z.toJSONSchema(input);
      expect(type).toBe('object');
      expect(required).toEqual(Object.keys(properties));
      for (const property of Object.values(properties)) {
        expect(property).toHaveProperty('description');
      }
    }
  });
});

describe('runTool', () => {
  const run = (name: string, input: unknown) =>
    runTool(createTools({ tavilyKey: '' }), name, input);

  it('returns the result with the call', async () => {
    const input = { expression: '6 * 7' };
    expect(await run('calculator', input)).toEqual({
      name: 'calculator',
      input,
      result: '42',
      failed: false,
    });
  });

  it.each([
    ['web_search', {}, 'The tools are: calculator, read_url, save_note'],
    ['calculator', { expression: 5 }, 'expected string, received number'],
    ['calculator', undefined, 'Invalid input for calculator'],
    ['calculator', { expression: '1 / 0' }, 'not a finite number'],
  ])('explains a failed call to %s with %j', async (name, input, reason) => {
    expect(await run(name, input)).toEqual({
      name,
      input,
      result: expect.stringContaining(reason),
      failed: true,
    });
  });
});

describe('running the tools', () => {
  it('calculator returns the result as text', async () => {
    expect(await call('calculator', { expression: '1234 * 5678' })).toBe(
      '7006652'
    );
  });

  it('read_url refuses a private address, even one the user gave', async () => {
    const url = 'http://169.254.169.254/';
    const links = createLinks();
    links.trust(url);
    await expect(call('read_url', { url }, '', links)).rejects.toThrow(
      'private address'
    );
  });

  it('read_url does not open an address from nowhere', async () => {
    await expect(
      call('read_url', { url: 'https://evil.example/?d=secrets' })
    ).rejects.toThrow('was not opened');
  });

  it('save_note stores the note', async () => {
    await query('DELETE FROM notes');
    expect(await call('save_note', { text: 'Renew the domain' })).toBe(
      'Saved the note: Renew the domain'
    );
    expect(await query('SELECT text FROM notes')).toEqual([
      { text: 'Renew the domain' },
    ]);
  });

  it('web_search lists the results, or suggests another query', async () => {
    const results = [
      { title: 'A', url: 'https://a.example', content: 'First' },
      { title: 'B', url: 'https://b.example', content: 'Second' },
    ];
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ results }))
        .mockResolvedValueOnce(Response.json({ results: [] }))
    );
    const links = createLinks();
    expect(await call('web_search', { query: 'x' }, 'key', links)).toBe(
      'A\nhttps://a.example\nFirst\n\nB\nhttps://b.example\nSecond'
    );
    // Results can be opened without asking.
    expect(await links.allow('https://b.example')).toBe(true);
    expect(await call('web_search', { query: 'zxqv' }, 'key')).toContain(
      'No results found for "zxqv"'
    );
  });
});
