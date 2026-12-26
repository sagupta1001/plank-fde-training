import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

const POLICIES_DIR = path.join(process.cwd(), 'content', 'policies');

/** Instructions for writing policies, kept beside them. Not a policy. */
const INSTRUCTIONS_FILE = 'CLAUDE.md';

export const PolicyMetadataSchema = z.strictObject({
  title: z.string().trim().min(1),
  owner: z.enum(['Finance', 'IT', 'Operations', 'Support']),
  updated: z.iso.date(),
});

/** The file name without its extension, used in the policy's URL. */
const SlugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

const PolicySchema = PolicyMetadataSchema.extend({
  slug: SlugSchema,
  /** The Markdown body, without the front matter. */
  content: z.string().trim().min(1),
});

export type Policy = z.infer<typeof PolicySchema>;

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/;

/** Parses one policy file, and names the file in the error if it is invalid. */
export function parsePolicy(fileName: string, source: string): Policy {
  const match = FRONT_MATTER.exec(source);
  if (!match) {
    throw new Error(`Invalid policy ${fileName}: missing front matter`);
  }
  const [, frontMatter, content] = match;

  try {
    const metadata = PolicyMetadataSchema.parse(parse(frontMatter));
    return PolicySchema.parse({
      ...metadata,
      slug: path.basename(fileName, '.md'),
      content,
    });
  } catch (error) {
    const reason =
      error instanceof z.ZodError ? z.prettifyError(error) : String(error);
    throw new Error(`Invalid policy ${fileName}: ${reason}`, { cause: error });
  }
}

/** Every policy, ordered by title. Files are read once per cache lifetime. */
export async function listPolicies(): Promise<Policy[]> {
  'use cache';
  return readdirSync(POLICIES_DIR)
    .filter(
      (fileName) => fileName.endsWith('.md') && fileName !== INSTRUCTIONS_FILE
    )
    .map((fileName) =>
      parsePolicy(
        fileName,
        readFileSync(path.join(POLICIES_DIR, fileName), 'utf8')
      )
    )
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** Refuses anything that is not a slug, such as a path, before reading files. */
export async function getPolicy(slug: string): Promise<Policy | undefined> {
  if (!SlugSchema.safeParse(slug).success) return undefined;
  return (await listPolicies()).find((policy) => policy.slug === slug);
}
