# API routes

A route is a folder containing three files:

- `route.ts`: the HTTP handlers
- `types.ts`: the Zod schemas and the types inferred from them
- `route.test.ts`: tests that call the handlers directly

`requests/` is the example to follow.

## Schemas are the contract

- The schemas define what a route accepts and returns. Changing one changes the API, so update the callers and tests with it.
- Parse input with a schema before using it, and parse every response body, errors included, before sending it.
- Infer types with `z.infer`; don't write them by hand.
- Import domain schemas such as `RequestSchema` from `src/lib` rather than redefining them in `types.ts`.
- In tests, check the status code and parse the body with the route's schema.

## Status codes

| Code | When                                                                         |
| ---- | ---------------------------------------------------------------------------- |
| 200  | A read succeeded                                                             |
| 201  | A resource was created                                                       |
| 400  | The body is not valid JSON, or fails its schema (include the Zod `issues`)   |
| 413  | The body is too large                                                        |
| 415  | The `Content-Type` of a request with a body is not `application/json`        |
| 429  | The caller has reached a rate limit                                          |
| 500  | The response failed its own schema (send a generic message, not the details) |
| 503  | A service the route depends on, such as the database, is unreachable         |

Error bodies have the shape `{ error, issues? }`.

## Handlers hold no logic

A handler checks the request, calls a function in `src/lib`, and returns the result. Business rules and data access belong in `src/lib`, with their own tests, so that pages and server actions can use them too.
