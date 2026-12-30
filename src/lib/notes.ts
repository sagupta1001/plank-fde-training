import { z } from 'zod';
import { query } from './db';

const NoteSchema = z.object({
  id: z.uuid(),
  text: z.string().trim().min(1, 'A note cannot be empty'),
});

export type Note = z.infer<typeof NoteSchema>;

export async function saveNote(text: string): Promise<Note> {
  const [row] = await query(
    'INSERT INTO notes (text) VALUES ($1) RETURNING id, text',
    [NoteSchema.shape.text.parse(text)]
  );
  return NoteSchema.parse(row);
}
