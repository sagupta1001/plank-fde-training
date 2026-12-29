import { io } from 'next/cache';
import { query } from './db';
import {
  RequestSchema,
  type RequestFilters,
  type WorkRequest,
} from './request-model';

/**
 * Selects a row in the shape RequestSchema expects. Drivers turn a timestamptz
 * into a Date, so createdAt is written as an ISO 8601 string here.
 */
const COLUMNS = `id, title, details, team, priority, status,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;

/** What createRequest stores. The database generates the ID. */
const NewRequestSchema = RequestSchema.omit({ id: true });

/** Postgres raises an error, not an empty result, for an ID that isn't a UUID. */
function isRequestId(id: string): boolean {
  return RequestSchema.shape.id.safeParse(id).success;
}

export async function createRequest(
  data: Partial<Omit<WorkRequest, 'id' | 'status'>>,
  status: WorkRequest['status'] = 'Open'
): Promise<WorkRequest> {
  const request = NewRequestSchema.parse({ ...data, status });
  const [row] = await query(
    `INSERT INTO requests (title, details, team, priority, status, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${COLUMNS}`,
    [
      request.title,
      request.details,
      request.team,
      request.priority,
      request.status,
      request.createdAt,
    ]
  );
  return RequestSchema.parse(row);
}

/** Every request, in the order they were added. */
export async function listRequests(): Promise<WorkRequest[]> {
  // Keeps the list out of the prerendered page, so it is read on each request.
  await io();
  const rows = await query(`SELECT ${COLUMNS} FROM requests ORDER BY position`);
  return rows.map((row) => RequestSchema.parse(row));
}

export async function getRequest(id: string): Promise<WorkRequest | undefined> {
  await io();
  if (!isRequestId(id)) return undefined;
  const [row] = await query(`SELECT ${COLUMNS} FROM requests WHERE id = $1`, [
    id,
  ]);
  return row && RequestSchema.parse(row);
}

/**
 * Returns the updated request and the status it had before, or undefined when
 * the ID is unknown.
 */
export async function updateRequest(
  id: string,
  { status }: Pick<WorkRequest, 'status'>
): Promise<
  { request: WorkRequest; previousStatus: WorkRequest['status'] } | undefined
> {
  if (!isRequestId(id)) return undefined;
  const [row] = await query(
    // The lock keeps another change from landing between the read and the write.
    `UPDATE requests SET status = $2
     FROM (
       SELECT id AS old_id, status AS old_status
       FROM requests WHERE id = $1 FOR UPDATE
     ) AS old
     WHERE id = old_id
     RETURNING ${COLUMNS}, old_status AS "previousStatus"`,
    [id, status]
  );
  return (
    row && {
      request: RequestSchema.parse(row),
      previousStatus: RequestSchema.shape.status.parse(row.previousStatus),
    }
  );
}

export async function listNewestRequests({
  team,
  status,
}: RequestFilters = {}): Promise<WorkRequest[]> {
  await io();
  // position keeps later insertions ahead when timestamps are equal.
  const rows = await query(
    `SELECT ${COLUMNS} FROM requests
     WHERE ($1::text IS NULL OR team = $1)
       AND ($2::text IS NULL OR status = $2)
     ORDER BY created_at DESC, position DESC`,
    [team ?? null, status ?? null]
  );
  return rows.map((row) => RequestSchema.parse(row));
}
