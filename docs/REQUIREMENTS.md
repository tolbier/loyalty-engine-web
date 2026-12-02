# Requirements and implementation roadmap

This roadmap translates [the project brief](CHALLENGE.md) into small,
verifiable steps for the frontend, `loyalty-engine-web`. It describes intended
behavior, not completed implementation. Steps remain unchecked until reviewed
and verified.

## Objective

Build a standalone React application that consumes the Loyalty Engine API over
HTTP and, later, Phoenix Channels. The frontend shows members, wallets, and
points activity, and lets a user earn or redeem points. It never imports
backend code and never assumes a request succeeded before the API confirms it.

The first milestone is deliberately minimal: show what the API exposes today
and let a user create members.

```text
Browser -> loyalty-engine-web (React, static build)
  -> HTTP JSON:API; later Phoenix Channels over WebSockets
  -> loyalty-engine-api
```

## Constraints

| Constraint | Source |
| --- | --- |
| Independent Git repository, dependencies, CI, build, and deployment | Brief §2 |
| React, TypeScript, Vite; Vitest and React Testing Library | Brief §6 |
| No Redux at the start; built-in React state first | Brief §3 |
| React Router when routing is introduced; TanStack Query may be introduced | Brief §6 |
| API base URL from environment configuration, never a hard-coded production URL | LE-003 |
| Frontend validation is for user experience; the backend enforces all rules | Brief §4, rule 10 |
| Loading, success, validation, and server-error states are visible | Brief §7 |
| TDD by default; component and interaction tests for user-visible behavior | Brief §10 |
| Static deployment, Cloudflare Pages or similar | Brief §6 |

## API contract today

The backend deviates from the brief's initial API direction in ways the
frontend must follow. The source of truth is the API repository's
`docs/DECISIONS.md` and its `requests/*.http` files.

| Method | Path | Status |
| --- | --- | --- |
| `GET` | `/api/health` | Implemented: readiness, 200 or 503 |
| `POST` | `/api/members` | Implemented: creates the member and its wallet |
| `GET` | `/api/members` | Implemented: paginated with `page[number]`, `page[size]` |
| `GET` | `/api/members/:id` | Implemented |
| `GET` | `/api/members/:member_id/wallets` | Implemented, paginated; replaces `/members/:id/wallet` |
| `GET` | `/api/wallets/:id` | Implemented: includes `balance` |
| — | Earn, redeem, transaction history | Planned in API roadmap section 6 |

Contract details that affect the frontend:

- Documents follow JSON:API. Requests with a body send
  `Content-Type: application/vnd.api+json`; plain `application/json` is
  rejected with 415.
- Errors are JSON:API error documents with `status`, `code`, and, for
  validation, `source.pointer` such as `/data/attributes/email`.
- Collections return `links` (first, prev, next, last) and `meta.total`.
- CORS allows configured origins, methods `GET` and `POST`, and headers
  `accept` and `content-type`. The local origin must be added to the API's
  `CORS_ALLOWED_ORIGINS`.

## Roadmap

Section 1 is the minimal application: it shows what the API exposes today and
creates members. Section 2 hardens the foundation once the MVP works. Sections
3 to 5 follow the API roadmap and are refined before they start.

### 1. Minimal application (MVP)

- [x] **1.1** Generate the React + TypeScript + Vite application in its own Git
  repository, with strict TypeScript, Vitest, React Testing Library, and a
  `.gitignore` for dependencies, build output, and local environment files.
  Pin Node.js in `.tool-versions` for asdf, and npm in `packageManager`.
- [x] **1.2** Read the API base URL from `VITE_API_BASE_URL`, with a safe local
  default in `.envrc.example`, loaded with direnv. A missing or invalid value
  fails on load.
- [x] **1.3** Add one small API client module that builds URLs, sends the
  JSON:API headers, and parses member, wallet, collection, and error documents
  into typed values. Components never build URLs or read raw JSON:API.
- [x] **1.4** Show the API status from `GET /api/health`: available, or
  unavailable for a 503 or a network or CORS failure.
- [x] **1.5** Show the member list with loading, empty, and error states, and
  previous and next navigation, above and below the list, driven by the API's
  `links` and `meta.total`.
- [x] **1.6** Show a selected member's details, and their wallets and balances
  from `GET /api/members/:id/wallets`; an unknown member shows a not-found
  state. Plain React state selects the member, with no router, and keeps the
  members page when going back.
- [x] **1.7** Add the member creation form. Server validation errors appear on
  their fields through `source.pointer` (for example `taken` on email), and
  the list shows the member only after the API confirms it.
- [x] **1.8** Test the list, details, and form, including validation and
  server errors, with fake API clients instead of a network mocking library.
- [x] **1.9** Write a short README: prerequisites, configuration, how to start
  the API with this origin in `CORS_ALLOWED_ORIGINS`, and how to run the app.

Acceptance: against the local API, a user sees the API status, browses members
and their wallets, and creates a member; `dev`, `build`, and `test` run
locally.

### 2. Foundation hardening (after the MVP)

- [ ] **2.1** Create `docs/ARCHITECTURE.md` and `docs/DECISIONS.md`, recording
  the decisions taken in section 1 and how the brief's project guidance
  applies to a React frontend.
- [ ] **2.2** Configure ESLint and a formatter, and add one quality command.
- [ ] **2.3** Add a GitHub Actions workflow running lint, type check, tests,
  and build.
- [ ] **2.4** Decide routing (React Router) and server-state handling (plain
  hooks or TanStack Query) before the views grow, and record the reason.

Acceptance: CI is green and the decisions are documented, without presenting
planned behavior as implemented.

### 3. Points ledger (Sprint 3)

Starts after API roadmap step 6.8 defines the earn, redeem, and history
endpoints.

- [ ] **3.1** Align with the API's idempotency-key contract: generate one key
  per user intent and reuse it on retries of that intent.
- [ ] **3.2** Add the transaction form to earn or redeem points, accepting only
  positive integers, disabling double submission, and showing insufficient
  balance and other domain errors from the API.
- [ ] **3.3** Show the wallet's transaction history, paginated.
- [ ] **3.4** Refresh the balance and history only from confirmed API
  responses.
- [ ] **3.5** Add the dashboard: a concise overview of members and points
  activity, limited to what the API exposes.
- [ ] **3.6** Test success, validation, insufficient balance, network failure,
  and retry with the same key.

Acceptance: the three views of the brief, dashboard, member details, and
transaction form, work against the local API.

### 4. Real-time updates (Sprint 5)

Starts after API roadmap section 8 defines topics and payloads.

- [ ] **4.1** Add a Phoenix Channels client and decide where the socket lives
  in the component tree.
- [ ] **4.2** Subscribe to the relevant wallet or member topic and update the
  view when a confirmed transaction event arrives.
- [ ] **4.3** Handle disconnect and reconnect, refetching to recover missed
  events.
- [ ] **4.4** Test subscription, event handling, and reconnection.

Acceptance: a movement made in one browser appears in another without a
refresh.

### 5. Deployment and portfolio milestone

- [ ] **5.1** Check current Cloudflare Pages pricing and limits, and record the
  decision.
- [ ] **5.2** Deploy the static build with the production API base URL from
  configuration, and add the deployed origin to the API's CORS allow list.
- [ ] **5.3** Add independent deployment from CI.
- [ ] **5.4** Decide public-demo safety with the API: write access, data
  isolation between visitors, and rate limiting, before opening writes.
- [ ] **5.5** Publish the architecture documentation and a demo walkthrough.

Acceptance: the public frontend works against the deployed API, and visitors
cannot alter each other's data.

## Non-goals

Redux or elaborate state architecture, authentication before the core
workflow, server-side rendering, and end-to-end tests before there are enough
user journeys to justify them. See section 12 of [the brief](CHALLENGE.md).
