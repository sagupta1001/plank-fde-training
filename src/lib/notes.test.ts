import { beforeEach, describe, expect, it } from 'vitest';
import { query } from './db';
import { saveNote } from './notes';

beforeEach(async () => {
  await query('DELETE FROM notes');
});

describe('saveNote', () => {
  it('stores the trimmed text with an ID and a time', async () => {
    const note = await saveNote("  Ana's laptop is due on Friday \n");

    expect(note.text).toBe("Ana's laptop is due on Friday");
    expect(await query('SELECT * FROM notes')).toEqual([
      { ...note, created_at: expect.any(Date) },
    ]);
  });

  it('refuses an empty note', async () => {
    await expect(saveNote('  ')).rejects.toThrow('cannot be empty');
    expect(await query('SELECT * FROM notes')).toEqual([]);
  });
});
