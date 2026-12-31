import { io } from 'next/cache';
import { z } from 'zod';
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

/** The newest requests first: all of them, unless there is a limit. */
export async function listNewestRequests(
  { team, status }: RequestFilters = {},
  limit?: number
): Promise<WorkRequest[]> {
  await io();
  // position keeps later insertions ahead when timestamps are equal.
  const rows = await query(
    `SELECT ${COLUMNS} FROM requests
     WHERE ($1::text IS NULL OR team = $1)
       AND ($2::text IS NULL OR status = $2)
     ORDER BY created_at DESC, position DESC
     LIMIT $3::int`,
    [team ?? null, status ?? null, limit ?? null]
  );
  return rows.map((row) => RequestSchema.parse(row));
}

/** A count of requests, by at most one column. The other columns are null. */
const CountSchema = z.object({
  status: RequestSchema.shape.status.unwrap().nullable(),
  team: z.string().nullable(),
  priority: RequestSchema.shape.priority.unwrap().nullable(),
  count: z.number(),
});

/** Caps what one request can add to the cost of every generated page. */
const MAX_TITLE = 200;
const MAX_TEAM = 100;
const MAX_TEAMS = 20;

export type RequestSummary = {
  total: number;
  byStatus: Record<WorkRequest['status'], number>;
  /** The teams that have requests, busiest first. The smallest are joined. */
  byTeam: Record<string, number>;
  byPriority: Record<WorkRequest['priority'], number>;
  /** The 10 latest, without their details, which can be long. */
  latest: Omit<WorkRequest, 'details'>[];
};

/** The state of all requests in numbers, with the latest ones. */
export async function requestSummary(): Promise<RequestSummary> {
  await io();
  const [rows, latest] = await Promise.all([
    query(
      `SELECT status, team, priority, count(*)::int AS count FROM requests
       GROUP BY GROUPING SETS ((), (status), (team), (priority))
       ORDER BY count DESC, team`
    ),
    listNewestRequests({}, 10),
  ]);

  const summary: RequestSummary = {
    total: 0,
    // Zeros say that there are none, where a gap would leave it open.
    byStatus: { Open: 0, 'In Progress': 0, Done: 0 },
    byTeam: {},
    byPriority: { Low: 0, Medium: 0, High: 0 },
    latest: latest.map(({ id, title, team, priority, status, createdAt }) => ({
      id,
      title: title.slice(0, MAX_TITLE),
      team: team.slice(0, MAX_TEAM),
      priority,
      status,
      createdAt,
    })),
  };
  for (const row of rows) {
    const { status, team, priority, count } = CountSchema.parse(row);
    if (status) summary.byStatus[status] = count;
    else if (team !== null) {
      const known = Object.keys(summary.byTeam).length < MAX_TEAMS;
      const name = known ? team.slice(0, MAX_TEAM) : 'Other teams';
      summary.byTeam[name] = (summary.byTeam[name] ?? 0) + count;
    } else if (priority) summary.byPriority[priority] = count;
    else summary.total = count;
  }
  return summary;
}
