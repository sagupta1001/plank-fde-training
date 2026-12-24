# WorkBot Backlog

## Ticket Summary

| Ticket | Title                                        | Size |
| ------ | -------------------------------------------- | ---- |
| WB-5   | Add Request Data Model and In-Memory Storage | M    |
| WB-6   | Add New Request Intake Form                  | M    |
| WB-7   | Add Requests List                            | M    |
| WB-8   | Add Requests API                             | M    |
| WB-9   | Add Admin Layout and Side Navigation         | M    |
| WB-10  | Add Admin Overview Dashboard                 | M    |
| WB-11  | Move Settings Page to Admin                  | S    |
| WB-12  | Add Request Detail Page                      | M    |
| WB-13  | Add Request Status Changes                   | M    |
| WB-14  | Add Request List Filters                     | M    |
| WB-15  | Add Company Policies                         | M    |
| WB-16  | Move Requests into Postgres                  | L    |
| WB-17  | Build a Database MCP Server                  | M    |
| WB-18  | Track the Intake Funnel                      | M    |
| WB-19  | Build a PostHog MCP Server                   | M    |

---

## WB-5: Add Request Data Model and In-Memory Storage

**Size:** M

### Acceptance Criteria

1. A Zod schema validates requests with `title`, `details`, `team`, and `priority`, trims text fields, and applies defaults for `team` and `priority`.
2. The inferred TypeScript request type is exported, and `createRequest` validates, stores, and returns valid requests.
3. `listRequests` returns all requests stored in the shared in-memory list.
4. Unit tests verify trimming, defaults, successful creation and listing, and rejection of invalid requests.

## WB-6: Add New Request Intake Form

**Size:** M

### Acceptance Criteria

1. `/requests/new` displays a form with title, details, team, and priority fields using shadcn/ui `Input`, `Textarea`, and `NativeSelect` components.
2. Submitting invalid data displays field-level validation errors without navigating away from the form.
3. Submitting valid data creates the request through a Server Action and redirects to the requests list.
4. The form displays appropriate labels, validation feedback, and required-field indicators.

## WB-7: Add Requests List

**Size:** M

### Acceptance Criteria

1. `/requests` displays existing requests in a table with priority and status badges.
2. When no requests exist, the page displays an empty state with a button linking to `/requests/new`.
3. The application header includes a link to `/requests`.

## WB-8: Add Requests API

**Size:** M

### Acceptance Criteria

1. `GET /api/requests` returns all stored requests in a response validated by the response schema.
2. `POST /api/requests` validates incoming data using the existing request schema, creates a valid request, and returns the created request.
3. Invalid POST payloads return an appropriate HTTP error response with validation details.
4. Automated tests parse every API response through the response schema, covering successful GET and POST requests and invalid POST payloads.

## WB-9: Add Admin Layout and Side Navigation

**Size:** M

### Acceptance Criteria

1. `/admin` routes display a shared layout with side navigation and a main content area.
2. The side navigation provides links to the available admin sections and indicates the active section.
3. Admin pages render their content within the shared layout across navigation.

## WB-10: Add Admin Overview Dashboard

**Size:** M

### Acceptance Criteria

1. The overview displays one card for each request status, showing the correct count of requests in that status.
2. The overview displays the five most recently created requests, ordered newest first.
3. The overview displays fewer than five requests when fewer than five exist, and an appropriate empty state when no requests exist.

## WB-11: Move Settings Page to Admin

**Size:** S

### Acceptance Criteria

1. The existing settings page is accessible at `/admin/settings` with its current functionality preserved.
2. The settings page renders within the shared admin layout, with the Settings navigation item active.
3. The old `/settings` route redirects to `/admin/settings`.

## WB-12: Add Request Detail Page

**Size:** M

### Acceptance Criteria

1. `/requests/[id]` displays the selected request's full details, including badges for team, priority, and status.
2. Visiting `/requests/[id]` with an unknown ID returns a 404 page.
3. Each request title in `/requests` links to its corresponding detail page.

## WB-13: Add Request Status Changes

**Size:** M

### Acceptance Criteria

1. The request detail page displays one button for each available status other than the request's current status.
2. Selecting a status button invokes a Server Action that updates the request's status.
3. After a successful update, `refresh()` is called and the detail page displays the updated status.

## WB-14: Add Request List Filters

**Size:** M

### Acceptance Criteria

1. `/requests` displays team and status filter options as rows of links.
2. Selecting a filter updates the URL using `team` and/or `status` query parameters and displays the matching requests.
3. A Zod schema parses the query parameters, ignoring unknown or invalid values without breaking the list.
4. Opening a filtered URL directly displays the same filtered results as selecting those filters through the UI.

## WB-15: Add Company Policies

**Size:** M

### Acceptance Criteria

1. Eight company policies exist as Markdown files with front matter containing validated metadata.
2. A single module reads and validates policy files, exposing the policy data to the application.
3. `/policies` displays all eight policies with links to their individual pages.
4. `/policies/[slug]` renders the corresponding policy content, and unknown slugs return a 404.

## WB-16: Move Requests into Postgres

**Size:** L

### Description

Move request persistence from in-memory storage to PostgreSQL using `postgres.js` and PGlite. Both implementations must run the same SQL, allowing local development and tests without requiring a database server.

### Study First

- [Postgres documentation](https://www.postgresql.org/docs/)
- [postgres.js](https://github.com/porsager/postgres)
- [PGlite documentation](https://pglite.dev/docs/)

### Acceptance Criteria

1. `src/lib/db.ts` exposes a `query(text, params)` function that executes parameterized SQL and returns rows as objects. It uses postgres.js with a `postgres://` URL, embedded PGlite at `.data/pg` without a URL, and in-memory PGlite when tests provide `memory://`.
2. `src/lib/schema.ts` defines idempotent schema statements that run at database startup. Request schemas, constants, and labels move into database-independent `src/lib/request-model.ts`, while database queries remain in `src/lib/requests.ts`.
3. `createRequest`, `listRequests`, `getRequest`, and `updateRequest` use SQL, and every returned database row is parsed through the `WorkRequest` schema.
4. `/api/health` executes `SELECT 1` and returns HTTP 503 when the database is unreachable. The application also includes `error.tsx` and `not-found.tsx` for error-boundary and 404 handling.

### Local Setup

On macOS:

```bash
brew install postgresql@18
brew services start postgresql@18
createdb workbot
```

Set the database connection in `.env.local`:

```env
DATABASE_URL=postgres://localhost/workbot
```

## WB-17: Build a Database MCP Server

**Size:** M

### Description

Build a read-only MCP server that exposes the WorkBot PostgreSQL database to Claude Code through tools and resources. Use the TypeScript MCP SDK and stdio transport.

### Study First

- [MCP Server Quickstart (TypeScript)](https://modelcontextprotocol.io/quickstart/server)
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- Claude Code local MCP server configuration using `.mcp.json`

### Acceptance Criteria

1. `src/mcp/database.ts` exports `databaseServer(query)` with three tools:
   - `query`: executes one statement and returns up to 100 rows.
   - `schema`: returns columns and constraints from `information_schema` and `pg_constraint`.
   - `describe-table`: returns a table's columns, row count, and five sample rows.

   It also registers a `tables` resource at `db://tables`.

2. Automated in-process tests use the MCP SDK `Client` and `InMemoryTransport` to connect to the server, create a request, and call each of the three tools.
3. The repository-root entry point `mcp/database.ts` opens a read-only connection using `DATABASE_URL` and serves the MCP server over stdio.
4. Claude Code can connect to the server through `.mcp.json`, verified using `/mcp`, and successfully answer how many requests each team has by calling the `query` tool.

### Done When

- In-process MCP tests pass.
- Claude Code successfully answers a question about the database using the MCP `query` tool.
- Database access is read-only.

## WB-18: Track the Intake Funnel

**Size:** M

### Description

Instrument WorkBot's request intake funnel using PostHog. Track four events throughout the request lifecycle without collecting personally identifiable information.

### Study First

- [PostHog Capture API](https://posthog.com/docs/api/capture)
- [Next.js `after()`](https://nextjs.org/docs/app/api-reference/functions/after)
- [Next.js Proxy guide](https://nextjs.org/docs/app/getting-started/proxy)

### Acceptance Criteria

1. `src/proxy.ts` creates a `visitor` cookie containing `crypto.randomUUID()` for each visitor. Its matcher excludes `/api`, `/_next`, and the favicon.
2. `src/lib/analytics.tsx` exports `track(event, properties)`, which sends events to PostHog using `after()` and does nothing when `POSTHOG_KEY` is missing. It also exports a `Track` component that sends a page-view event within a `Suspense` boundary.
3. The application tracks the following events using `snake_case` names:
   - `request_form_viewed` — when the request form is viewed.
   - `request_submitted` — when a request is successfully submitted.
   - `request_viewed` — when a request detail page is viewed.
   - `request_status_changed` — when a request's status changes.

   Events include relevant record properties such as `requestId` and `team`. Tracking is integrated into the submit and status actions, detail page, and request form.

4. `POSTHOG_KEY` is configurable through the environment, and the funnel can be exercised locally by opening the form, submitting a request, viewing it, and changing its status.

### Done When

- All four events appear in PostHog's activity view.
- The three events after the form view include the request ID as a property.
- No event contains personal data.

### Environment

```env
POSTHOG_KEY=your-posthog-project-key
```

## WB-19: Build a PostHog MCP Server

**Size:** M

### Description

Build a second MCP server that connects to PostHog's API, allowing Claude Code to inspect captured events, identify gaps in the intake funnel, and verify analytics changes.

### Study First

- [PostHog Project API](https://posthog.com/docs/api)

### Acceptance Criteria

1. `src/mcp/posthog.ts` exports `posthogServer(api)` with three tools:
   - `get-events`: retrieves events filtered by event name, visitor, and time window.
   - `get-event-definitions`: lists event names PostHog has recorded.
   - `check-event-fired`: returns a one-sentence answer indicating whether an event was captured within the last N minutes.

   The server strips PostHog's internal `$` properties from returned data.

2. Automated tests use a fake `fetch` to verify the API URLs constructed by the server and the shape of its returned data.
3. The repository-root entry point `mcp/posthog.ts` serves the MCP server over stdio and reads `POSTHOG_PROJECT_ID` and `POSTHOG_PERSONAL_KEY` from `.env.local`. The server is registered in `.mcp.json`, following the database MCP server's configuration pattern.
4. Claude Code can query PostHog through the server, inspect the four intake funnel events, identify missing events or properties, add the missing instrumentation, and verify the results after running the funnel again.

### Done When

- Claude Code retrieves all four funnel events from PostHog through the MCP server, including their properties.
- Claude Code identifies which funnel step has no event and which event is missing a property.
- After Claude Code adds the missing instrumentation and the funnel is run again, a second query confirms the changes.

### Environment

```env
POSTHOG_PROJECT_ID=your-project-id
POSTHOG_PERSONAL_KEY=your-personal-api-key
```

Use the project key for event capture and the personal API key for reading events.
