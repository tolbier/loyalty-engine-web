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
| `GET` | `/api/wallets/:id` | Implemented: balances per currency in the included `accounts` |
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
creates members. Section 2 deploys it to production. Section 3 hardens the
foundation. Sections 4 to 6, 8 to 10, 12, and 14 follow the API roadmap, section
7 gives the app its visual design, section 11 reviews the whole application,
section 13 hardens the client, and all are refined before they start. The GitHub
Project's backlog orders the tickets of this repository and of the API together.

### 1. Minimal application (MVP)

- [x] **1.1** Generate the React + TypeScript + Vite application in its own Git
  repository, with strict TypeScript, Vitest, React Testing Library, and a
  `.gitignore` for dependencies, build output, and local environment files.
  Pin Node.js in `.node-version`, and npm in `packageManager`.
- [x] **1.2** Read the API base URL from `VITE_API_BASE_URL`, with a safe local
  default in `.env.development` and the deployed API in `.env.production`. A
  missing or invalid value fails on load.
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

### 2. Production deployment

Deploys the MVP as an assets-only Cloudflare Worker, built from GitHub by
Workers Builds, against the API deployed on Fly.io
(`https://loyalty-engine-api.fly.dev`). Cloudflare's dashboard no longer offers
new Pages projects, so the static site uses Workers static assets instead.

- [x] **2.1** Check current Cloudflare pricing and limits for this use, and
  record the decision in `docs/DEPLOYMENT.md`: the free plan fits.
- [x] **2.2** Create the Worker from this GitHub repository with an
  assets-only `wrangler.jsonc` serving `dist`: production branch `main`, build
  command `npm run build`, deploy command `npx wrangler deploy`, and Node.js
  pinned in `.node-version`, which both the build and asdf read. Each push to
  `main` deploys production to
  `https://loyalty-engine-web.ltoyos.workers.dev`.
- [x] **2.3** Set `VITE_API_BASE_URL` to the deployed API in
  `.env.production`, with no dashboard build variable; preview builds use the
  same URL and, not being allowed by CORS, only show the interface.
- [x] **2.4** The API allows the production origin, and only it, in
  `CORS_ALLOWED_ORIGINS` in the `[env]` of its `fly.toml`. Done in the API
  repository by its ticket #48; step 2.6 verifies it from the deployed site.
- [x] **2.5** Decide, with the API, whether the public site may create members
  as it is, or which safeguards come first, before sharing its URL: the demo
  stays private behind Cloudflare Access, for members of the Cloudflare
  account only.
- [x] **2.6** Verify the deployed site in a browser: API status, member list,
  details, and creation; and document the deployment in
  `docs/DEPLOYMENT.md` and the README.
- [x] **2.7** Follow the wallet accounts of the API (its step 6.13): parse
  each wallet's balances per currency from the included `accounts`.

Acceptance: the deployed site, private behind Cloudflare Access, works against
the deployed API without CORS errors, deploys on each push to `main`, and its
deployment is documented.

### 3. Foundation hardening

- [x] **3.1** Create `docs/ARCHITECTURE.md` and `docs/DECISIONS.md`, recording
  the decisions taken in sections 1 and 2 and how the project's engineering
  principles apply to a React frontend.
- [x] **3.2** Organize the client as one app with a section per role, Partner,
  Operator, and Wallet, with React Router: the current client becomes the
  Partner section, and the other sections are added when their API sections
  start. This replaces the workspace of one app per audience, following the
  API's decision on identity and access (its section 7).
- [x] **3.3** Configure Biome as linter and formatter, instead of ESLint,
  which does not support TypeScript 7, and add one quality command.
- [x] **3.4** Add a GitHub Actions workflow running lint, type check, tests,
  and build, which deploys `main` with Wrangler only when they pass, replacing
  Workers Builds.
- [x] **3.5** Decide server-state handling, plain hooks or TanStack Query,
  before the views grow, and record the reason: TanStack Query, with the
  current views moved to it.
- [x] **3.6** Merge into `main` only through squashed pull requests that pass
  the `quality` check, with a ruleset like the API's and auto-merge.

Acceptance: CI is green and the decisions are documented, without presenting
planned behavior as implemented.

### 4. Points ledger in the Partner section

Starts after the API serves its endpoints under `/api/v1` (API step 7.3).

- [x] **4.1** Move the API client to `/api/v1`. The API serves `/api` and
  `/api/v1` during the transition, and retires `/api` in its step 7.4 once
  this step is deployed, so the deployed site never breaks.
- [x] **4.2** Align with the API's idempotency-key contract: generate one key
  per user intent and reuse it on retries of that intent.
- [x] **4.3** Add the transaction form to earn or redeem points, accepting only
  positive integers, disabling double submission, and showing insufficient
  balance and other domain errors from the API.
- [x] **4.4** Show the wallet's transaction history, paginated, and reverse a
  transaction from it.
- [x] **4.5** Refresh the balance and history only from confirmed API
  responses.
- [x] **4.6** Add the dashboard: a concise overview limited to what the API
  exposes, which is the number of members and the latest ones; step 5.7 adds
  the points activity once the API summarizes it.
- [x] **4.7** Test success, validation, insufficient balance, network failure,
  and retry with the same key.

Acceptance: the three views of the brief, dashboard, member details, and
transaction form, work against the local API.

### 5. Domain and sign-in

Starts with the API's domain and sign-in (API steps 7.4 and 7.5).

- [x] **5.1** Serve the app at `app.` of the project's domain from the Worker,
  and point `VITE_API_BASE_URL` to the API at `api.` of the same domain.
- [x] **5.2** Add sign-in with magic links: request the link, verify it, and
  keep the session in the API's cookie, sending credentials and the CSRF
  protection the API requires.
- [x] **5.3** Show only the sections the user's roles allow, and guard their
  routes.
- [x] **5.4** Scope the Partner section to the user's partner (API steps 7.6
  and 7.7): enrol a customer by customer reference and email instead of
  creating a member, and choose the currency of the points form from the
  partner's programs instead of typing it.
- [x] **5.5** Let a partner user create and revoke the partner's API keys (API
  step 7.8).
- [x] **5.6** Test sign-in, expired links, role-based navigation, and the
  partner scope.
- [x] **5.7** Show the partner's points summary in the dashboard: points
  earned, redeemed, and outstanding per program, and the latest transactions,
  each opening its member (API steps 7.11 and 7.16).
- [x] **5.8** Hide the partner's revoked API keys until the user asks to show
  them, since the API keeps them listed (API D47).

Acceptance: a signed-in partner user works only with their partner's
customers and ledger, and a visitor without a session sees only the sign-in.

### 6. Operator section

Starts after the API's operator views (API step 7.10).

- [x] **6.1** Add the Operator section: every partner, their programs, and
  every member, with their balances and enrolments, each with its details
  (API step 7.10, D22).
- [x] **6.2** Test the operator views and that other roles cannot reach them.
- [x] **6.3** Let an operator onboard a partner from the Operator section: its
  first program and first user, who gets an invitation (API step 7.13).
- [x] **6.4** Let an operator manage any partner in the Partner section, at
  `/operator/partners/:id/manage`, with a visible notice of whom they act for
  (API step 7.17, D23).
- [x] **6.5** Show the platform's summary in the Operator section, and each
  partner's activity in its details (API step 7.18).
- [x] **6.6** Search members by email in the Operator section, kept in the URL
  (API step 7.19).
- [x] **6.7** Run the ledger reconciliation and show its discrepancies in the
  Operator section (API step 7.20).
- [x] **6.8** Show the audit log in the Operator section (API step 7.21).
- [x] **6.9** Stop offering operators the Partner section at `/partner`, which
  acts for the demo partner: they manage partners only from the Operator
  section (D23, API step 7.22).
- [x] **6.10** Show each audit entry's details in the audit log: the member,
  points, and program of a movement, and what each other action names (API
  step 7.23).
- [x] **6.11** Show a colleague's invitation in the audit log: the
  `user_invited` action, its `users` subject, and the invited user's email
  (API step 7.14).
- [x] **6.12** Add a Users page to the Partner section: list the partner's
  users and invite a colleague by email (API steps 7.14 and 7.24).

Acceptance: an operator sees every partner and member, onboards partners, acts
for any partner with every action recorded, and checks the platform's totals,
reconciliation, and audit log, and no other role reaches the section.

### 7. Visual design

Starts once the Operator section is complete. Gives the app a layout and a
visual language that are usable and accessible, with its own CSS built on
custom properties, without a component library, and without changing the
semantic HTML the views already have.

- [x] **7.1** Add the design tokens and base styles: typography, a color
  palette whose text meets WCAG AA contrast, spacing, radii, a visible focus
  style, and `prefers-reduced-motion`.
- [x] **7.2** Lay out the app shell: a header with the brand and the session,
  the sections' and pages' navigation, and a centered, responsive content area.
- [x] **7.3** Style forms and buttons: fields, labels, field errors, primary,
  secondary, and destructive buttons, and their loading and disabled states.
- [x] **7.4** Style tables, pagination, and empty states, with tables that
  stay readable on small screens.
- [x] **7.5** Style alerts, status messages, and the cards of the overview,
  the dashboard, and the platform's totals.
- [x] **7.6** Audit accessibility: automated axe checks in the tests of the
  main views, a skip link, and a keyboard and screen reader review.
- [x] **7.7** Give the operator a *Platform* tab, the Operator section's
  home page: the platform's totals as cards and a table of the programs, each
  with its partner, which opens the partner's details, and their points
  earned, redeemed, and outstanding. The *Partners* tab keeps the onboarding
  form and the list of partners only.
- [x] **7.8** Polish the lists: names that open a page show as links rather
  than bordered buttons, figures align to the right with thousands
  separators, and a single page shows no *Previous* and *Next* buttons.
- [x] **7.9** Show the API's status as *API* and a dot: a filled green dot
  when it is available and a red cross when it is not, so the shape tells it
  apart without color, named with the full message, which a tooltip of its
  own shows on hover.
- [x] **7.10** Lay out each page as a body and a side column of widgets: the
  paginated tables in the body, and the forms, the cards, and the short
  tables in the column, which stacks below the body on small screens and is
  absent from pages without widgets. Forms in the column put their labels
  above full-width fields, and a single page of a list shows its page text
  once.
- [x] **7.11** Move the lists' filters to a *Filters* widget in the side
  column: the operator's search of members by email, and a choice of the
  partner whose audit log to show, or every partner's. Each partner in the
  operator's list of members opens its details.
- [x] **7.12** Navigate the pages with first, previous, next, and last
  buttons, *|<*, *<*, *>*, and *>|*, named for screen readers, and a field
  with the current page's number to go to any page, by its arrows at once or
  by a number typed with Enter or *Go*, with the count at the row's end, in
  the one `Pagination` that every paginated list shares.
- [x] **7.13** Lay out a partner's details for the operator as a body of its
  latest transactions and its members, a page at a time, each opening their
  details, and a side column of a *Members* card and a card per program with
  its points earned, redeemed, and outstanding, which replace the programs'
  two tables; the Partner section's overview shows the same cards.
- [x] **7.14** Filter the operator's members by partner, with a *Partner*
  filter beside *Email* kept in the URL, and replace the members of a
  partner's details with a *View members* button on its *Members* card that
  opens them filtered by the partner (API step 7.25).
- [x] **7.15** Replace *Latest transactions* with *Transactions*, every
  transaction of the partner, newest first, a page at a time with the page in
  the URL, each opening its member, in a partner's details for the operator
  and in the Partner section's *Overview* (API step 7.26).
- [x] **7.16** Name each transaction's member in *Transactions* by their
  customer reference, a link to the member, with their name beside it,
  instead of *View member* (API step 7.27).
- [x] **7.17** Show each transaction's member in *Transactions* as two
  columns under one *Member* header: the customer reference, a link to the
  member, and their name.
- [x] **7.18** Show a member's wallets above their transactions instead of in
  the side column, which cut off the balances: each program's name and
  balance, with the wallet's id as secondary text, and no pagination of a
  single page nor choice of a single wallet.

Acceptance: every view has a consistent, responsive layout, every text meets
WCAG AA contrast, and the app is usable with the keyboard alone and passes
the automated accessibility checks.

### 8. Webhooks in the Partner section

Starts after the API serves a partner's webhooks (API steps 8.2 and 8.3).

- [x] **8.1** Add *Webhooks* to the Partner section, also for an operator
  managing a partner: set the endpoint, the demo receiver by default or the
  partner's own URL, enabled or not, and rotate its secret, shown once; list
  what the demo receiver took; list the events, newest first a page at a
  time, with their status and attempts; and redeliver a failed event.
- [x] **8.2** Test the webhook views: the secret shown once, the attempts of
  an event, and the redelivery of a failed one.
- [x] **8.3** Show a one-time secret, a new API key's or a rotated webhook
  secret, from one shared component, and keep it out of the query and
  mutation caches; share the views' time format.
- [x] **8.4** Reset the managed partner's views when an operator changes
  partner, keying its section by the partner, so no form or secret of one
  partner shows or is saved for another.
- [x] **8.5** Keep a valid session when a sign-in link is invalid or
  expired, and when a `/me` sent before signing in answers after it.
- [x] **8.6** Split the JSON:API parsers by capability, ledger, identity,
  operator, and webhooks, over one module of shared helpers.
- [x] **8.7** Read the demo receiver's deliveries from the API's new
  authenticated route (API step 8.8).
- [x] **8.8** Show the webhooks' actions in the audit log, a set endpoint, a
  rotated secret, and a redelivered event (API step 8.3), with their
  subjects and details, instead of failing to load the whole log.
- [x] **8.9** Widen the pages to `96rem`, and put the side column above the
  body, instead of below it, when the body has no room beside it.
- [x] **8.10** Show the audit log's partner filter above its table, below
  its heading, instead of in a side column, so the table has the page's width.
- [x] **8.11** Wrap the audit log's *Subject* and *Details*, with *Details*
  at most `24rem` wide, so the table needs no horizontal scroll.
- [x] **8.12** Show a new API key above the keys, instead of in the side
  column, with curl examples of every task of the partner's API, until the
  user says the key is stored.
- [x] **8.13** Move the creation of an API key, with its secret and curl
  examples, to its own page, `api-keys/new`, grouping the examples with only
  the first group open, so the keys' page holds only the list.
- [x] **8.14** Offer the curl examples without a new key too, at
  `api-keys/help`, linked from the keys' page as *How to call the API*.
- [x] **8.15** Mark revoked API keys and delete them for good after a
  confirmation, which archives them (API step 8.17), and show
  `api_key_archived` in the audit log.
- [x] **8.16** Link the keys' page to the partner API's reference and its
  OpenAPI document, which the API serves, in a new tab.
- [x] **8.17** Link every page's header, before the API's status, to the
  project's GitHub repository, with GitHub's mark, in a new tab.
- [x] **8.18** Add *Operators* to the Operator section (API step 8.20): the
  operators with their status and last sign-in, the invitation of one on its
  own page, the revocation of another after a confirmation, never of oneself,
  and the audit log's labels of both actions.
- [x] **8.19** Label the sign-ins with an operator's demo link in the audit
  log (API step 8.21), whose link the sign-in page already takes.
- [x] **8.20** Simplify the README to what the web client does, its main
  features, its links, including the project board, and its documents,
  reference the API's README for the rest, and move the development guide to
  `docs/DEVELOPMENT.md`.
- [x] **8.21** Go to the page at once with the page field's arrows and arrow
  keys again in Firefox, which marks their steps as `insertReplacementText`.
- [x] **8.22** Set the demo receiver's failure rate in the endpoint form, so
  it fails that share of the deliveries and the retries can be tried by hand
  (API step 8.25).

Acceptance: a partner user sets its endpoint, sees why a delivery failed, and
redelivers it; no secret outlives its view, and no partner's data shows for
another.

### 9. Wallet section

Starts after the API serves members (API section 9).

- [x] **9.1** Add the Wallet section, `/wallet`, for members: their balances
  in every program and their history, a page at a time.
- [x] **9.2** Test the wallet views and that a member sees only their own data.
- [x] **9.3** Let a member add another email from the Wallet section and
  verify it on `/verify-email`, to see the points a partner keeps under it
  (API step 9.4).

Acceptance: a signed-in member sees their balances and history in every
program.

### 10. Imports in the Partner section

Starts after the API accepts and shows imports (API steps 10.2 to 10.5).

- [x] **10.1** Add *Imports* to the Partner section, also for an operator
  managing a partner: upload a JSON Lines file of customers and operations,
  with an example to download and the reason when the API rejects the file,
  and list the imports, newest first a page at a time.
- [x] **10.2** Show an import on its own page: its progress, refreshed until it
  ends, its totals, and its rows, filtered by their status, with the line,
  customer, operation, and the reason or the transaction of each. It opens on
  the failed rows when there are any, which can be downloaded.
- [x] **10.3** Show the `import.completed` events among the webhooks (API step
  10.6), and the upload of a file among the curl examples.

Acceptance: a partner user uploads a file, follows its progress, and sees
what each row did or why it failed.

### 11. Review of the application

A general review of the application, alongside the API's (API section 11). It
grows with a step for each improvement that the review finds in the web client.

- [x] **11.1** Sign in with a link pasted into the address bar while the sign-in
  page is open, such as an operator's demo link after signing out: read the
  token whenever the fragment changes, not only when the page mounts, and send
  each token once. Do the same for the email verification page.
- [x] **11.2** Show and edit the address ranges of each API key, `allowedIps`:
  optional when a key is created, replaced on an active key, and "any address"
  when empty, with the errors of an invalid range and of a revoked key. Label
  the audit action `api_key_allowed_ips_set`. Starts after API step 11.3.
- [x] **11.3** Inventory the constants in the code that could move to the
  configuration, with a default and a `VITE_` environment variable: their
  module, value, meaning, and whether to move them, in a document for the user
  to choose from.
- [x] **11.4** Read the repository's link from `VITE_REPO_URL` in
  `src/config.ts`, with its current value as the default, validated, and
  documented in the `.env` files, and state the validity of the emailed links
  without a number, since the API configures it. Record the decision.
- [x] **11.5** Follow the API's limits in force, read once from
  `GET /api/v1/settings`: the import file's size and lines, checked and shown
  before uploading, and the largest page of the lists read whole, the
  filters' partners, the programs, and the failed rows to download. Starts
  after API step 11.12. Record the decision.
- [x] **11.6** Stabilize `ledger.test.tsx`, which failed once in a full
  `npm run quality` and passed alone: its `findBy` queries wait 1 second, the
  default, while the whole suite loads the machine. Find what it waits for,
  and make the wait fit, for that test or for every test, without hiding a
  slow view.
- [x] **11.7** Serve security headers with every response, a Content Security
  Policy, `frame-ancestors 'none'`, HSTS, `nosniff`, and a referrer policy, so
  no page can frame the app and an injected script is limited, and run
  `npm audit` in CI.
- [x] **11.8** Keep one checks comment in the issue that a pull request
  closes, as the API's step 11.23 does: a workflow updates it each time a run
  of the pull request, or after the merge a run of `main`, is requested or
  completes, with every check's outcome and link. Amend D16.
- [x] **11.9** Show in the operator's audit log the entries that the API's use
  cases record since its step 11.27: a system actor, of type `system`, by the
  fixed id and the name of its job or task, such as `seed`, and the action
  `member_renamed`, labelled with the member and both names. Deploy it before
  the API's step 11.27, whose entries the log would otherwise fail to read.

Acceptance: every improvement that the review accepted is delivered.

### 12. Real-time updates

Starts after API roadmap section 12 defines topics and payloads.

- [ ] **12.1** Add a Phoenix Channels client and decide where the socket lives
  in the component tree.
- [ ] **12.2** Subscribe to the relevant wallet or member topic and update the
  view when a confirmed transaction event arrives.
- [ ] **12.3** Handle disconnect and reconnect, refetching to recover missed
  events.
- [ ] **12.4** Test subscription, event handling, and reconnection.

Acceptance: a movement made in one browser appears in another without a
refresh.

### 13. Harden the client

Follows the API's section 15, which hardens the platform for production.

- [ ] **13.1** Generate the client's types of the API's resources from its
  `openapi.json`, such as with `openapi-typescript`, so the type check fails
  when the client and the API's contract disagree.
- [ ] **13.2** Add end-to-end tests with Playwright of the main journeys,
  signing in, earning, and redeeming, against the real API in CI.

Acceptance: a change of the API's contract fails the client's type check, and
the main journeys pass against the real API.

### 14. Portfolio milestone

- [ ] **14.1** Make the demo public: with the API (its section 16), apply rate
  limiting and the reset or isolation of the demo data; show a notice that the
  data is public and fictitious; then remove Cloudflare Access, which sign-in
  replaces.
- [ ] **14.2** Publish the architecture documentation and a demo walkthrough.

Acceptance: visitors of the public demo cannot alter each other's data, and
the project is documented for readers of the portfolio.

## Non-goals

Redux or elaborate state architecture, authentication before the core
workflow, and server-side rendering. The brief deferred end-to-end tests until
there were enough user journeys; section 13 adds them now. See section 12 of
[the brief](CHALLENGE.md).
