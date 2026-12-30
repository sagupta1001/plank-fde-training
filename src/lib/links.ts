/** Decides which web addresses the model may open without asking the user. */
export type Links = {
  /** Allows every address in this text, which must not come from the model. */
  trust(text: string): void;
  /** True for a trusted address, or for one that the user then agrees to. */
  allow(url: string): Promise<boolean>;
};

const FULL_URL = /https?:\/\/[^\s<>"'`]+/gi;
/** An address typed without its scheme, such as example.com/pricing. */
const BARE_URL =
  /(?<![\w@/.-])(?:[a-z\d-]+\.)+[a-z]{2,}(?:[:/?][^\s<>"'`]*)?/gi;

function normalise(url: string): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const parsed = new URL(url);
  // The part after # is never sent.
  parsed.hash = '';
  return parsed.href;
}

/**
 * A page can tell the model to open an address that has the conversation in it,
 * which would send it to a stranger. So an address that came from neither the
 * user nor a search needs the user's agreement. `ask` gets one at a time, and
 * without it the answer is no.
 */
export function createLinks(
  ask: (url: string) => Promise<boolean> = async () => false
): Links {
  const trusted = new Set<string>();
  let lastAnswer: Promise<unknown> = Promise.resolve();

  const add = (url: string) => {
    const normal = normalise(url);
    if (normal) trusted.add(normal);
  };

  return {
    trust(text) {
      const bare = [...text.matchAll(BARE_URL)].flatMap(([address]) => [
        `https://${address}`,
        `http://${address}`,
      ]);
      const full = [...text.matchAll(FULL_URL)].map(([address]) => address);
      for (const address of [...full, ...bare]) {
        add(address);
        // Punctuation that follows an address is seldom part of it.
        add(address.replace(/[.,;:!?)\]}*]+$/, ''));
      }
    },
    async allow(url) {
      const normal = normalise(url);
      // Not an address, so nothing can be opened. The page reader says why.
      if (!normal) return true;
      const answer = lastAnswer.then(async () => {
        if (trusted.has(normal)) return true;
        const agreed = await ask(normal);
        if (agreed) trusted.add(normal);
        return agreed;
      });
      lastAnswer = answer.catch(() => {});
      return answer;
    },
  };
}
