/**
 * Statements that build the database schema. All of them run in order on every
 * start, so each must be safe to run again, against any earlier state.
 *
 * Never edit an earlier statement: a database that already ran it would not see
 * the edit. Add each change as a new statement at the end.
 */
export const schema: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS requests (
    id uuid PRIMARY KEY,
    title text NOT NULL,
    details text NOT NULL,
    team text NOT NULL DEFAULT 'General',
    priority text NOT NULL DEFAULT 'Medium',
    status text NOT NULL DEFAULT 'Open',
    created_at timestamptz NOT NULL DEFAULT now(),
    position bigint GENERATED ALWAYS AS IDENTITY
  )`,
  `ALTER TABLE requests ALTER COLUMN id SET DEFAULT gen_random_uuid()`,
  `CREATE TABLE IF NOT EXISTS notes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    text text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS chat_usage (
    key text PRIMARY KEY,
    count integer NOT NULL,
    expires_at timestamptz NOT NULL
  )`,
];
