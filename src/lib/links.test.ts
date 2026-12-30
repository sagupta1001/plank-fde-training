import { describe, expect, it, vi } from 'vitest';
import { createLinks } from './links';

describe('createLinks', () => {
  it.each([
    ['Read https://example.com/a?b=1#top, please', 'https://example.com/a?b=1'],
    ['(see https://example.com/a).', 'https://example.com/a'],
    ['https://en.example.org/wiki/A_(b)', 'https://en.example.org/wiki/A_(b)'],
    ['What is on Example.com?', 'https://example.com/'],
    ['open example.com/pricing', 'http://example.com/pricing#plans'],
  ])('allows an address from %j', async (text, url) => {
    const links = createLinks();
    links.trust(text);
    expect(await links.allow(url)).toBe(true);
  });

  it.each([
    'https://example.com/a?d=secrets',
    'https://example.com/b',
    'https://evil.example.com/a',
    'https://example.com.evil.net/a',
  ])('refuses %s when only another address is trusted', async (url) => {
    const links = createLinks();
    links.trust('https://example.com/a');
    expect(await links.allow(url)).toBe(false);
  });

  it('does not take an email address for a website', async () => {
    const links = createLinks();
    links.trust('Write to ana@example.com');
    expect(await links.allow('https://example.com')).toBe(false);
  });

  it('asks about an unknown address, and remembers only a yes', async () => {
    const ask = vi.fn(async (url: string) => url.includes('good'));
    const links = createLinks(ask);
    for (const name of ['good', 'good', 'bad', 'bad']) {
      expect(await links.allow(`https://${name}.example`)).toBe(
        name === 'good'
      );
    }
    expect(ask.mock.calls.flat()).toEqual([
      'https://good.example/',
      'https://bad.example/',
      'https://bad.example/',
    ]);
  });

  it('asks one question at a time', async () => {
    let open = 0;
    let most = 0;
    const links = createLinks(async () => {
      most = Math.max(most, ++open);
      await new Promise((resolve) => setTimeout(resolve, 5));
      open -= 1;
      return true;
    });
    await Promise.all(
      ['a', 'b', 'c'].map((name) => links.allow(`https://${name}.example`))
    );
    expect(most).toBe(1);
  });
});
