# Design decisions

This document records the design decisions of the web client, their reasons,
and their consequences. A decision describes what was agreed; see
[the architecture](ARCHITECTURE.md) for the current state. Decisions shared
with the API, such as its contract or identity and access, live in
[the API's decisions](https://github.com/tolbier/loyalty-engine-api/blob/main/docs/DECISIONS.md).

## D1. Keep decisions in this document

**Status.** Accepted in step 3.1.

**Context.** Sections 1 and 2 took their decisions in the roadmap, the README,
and `docs/DEPLOYMENT.md`, with no single place that explains why.

**Decision.** Record each decision here, numbered, with its context, decision,
reason, and consequences. A later decision that changes an earlier one says so
and leaves the earlier one as history. The roadmap states what to build; this
document, why.

**Consequences.** Each roadmap step that makes a design choice adds or updates
a decision. D2 to D10 record, after the fact, the decisions of sections 1
and 2.

## D2. Build a standalone React, TypeScript, and Vite application

**Status.** Accepted in step 1.1.

**Context.** The brief asks for two independent applications: the frontend has
its own repository, dependencies, build, and deployment, and never imports
backend code.

**Decision.** A React application in TypeScript, built by Vite and tested with
Vitest and React Testing Library. TypeScript is strict. Node.js is pinned in
`.node-version` and npm in `packageManager`, so local runs and Workers Builds
use the same versions (D9).

**Consequences.** The client reaches the API only over HTTP, and its types for
the API are its own (D5).

## D3. Read the API base URL from committed environment files

**Status.** Accepted in step 1.2; production URL since step 2.3.

**Context.** The brief forbids a hard-coded production URL, and the build runs
on Cloudflare, where build variables cannot differ between production and
previews.

**Decision.** `VITE_API_BASE_URL` comes from `.env.development` for
`npm run dev` and `.env.production` for every build, both committed, since the
URL is public and ends up in the JavaScript. An ignored `.env.local` or the
environment overrides it. `config.ts` validates it on load: a missing value,
or one that is not an http(s) URL, fails with a message that says so.

**Consequences.** Preview builds call the production API, whose CORS rejects
their origins, so previews only show the interface. The tests set their own
URL in `vite.config.ts`.

## D4. Keep the API behind one client module

**Status.** Accepted in step 1.3.

**Context.** Components that build URLs or read JSON:API would spread the
contract through the views and make them hard to test.

**Decision.** `src/api/` is the only code that knows the API's URLs, headers,
and JSON:API documents. `createApiClient` returns one function per operation,
which resolves with typed values or rejects with one of three errors:
`ApiError` with the error objects when the API answers with an error
document, `NetworkError` when no response arrives, including CORS failures,
and `ResponseFormatError` when a response has another shape. Components
receive only the functions they use, as props, and `App` passes them from the
one client built in `main.tsx`.

**Consequences.** A change of the API's contract touches `src/api/` only, and
components are tested with fake functions (D7).

## D5. Parse responses by hand into the client's own types

**Status.** Accepted in step 1.3; wallet accounts since step 2.7.

**Context.** The API had no machine-readable description when the client
started, and JSON:API spreads a resource across `data`, `relationships`, and
`included`.

**Decision.** `jsonApi.ts` parses each document into the types of `types.ts`,
resolving included wallets and accounts, and throws a `FormatProblem`, turned
into a `ResponseFormatError`, when a field is missing or of another type.
The client never trusts a response's shape.

**Consequences.** The parsers fail loudly when the API changes, as with its
wallet accounts in step 2.7. The API's `openapi.json`, from its step 6.25,
could later generate these types. Since step 8.6 the parsers live in
`api/parsers/`, one module per capability over a module of shared helpers,
instead of one file of every resource.

## D6. Use built-in React state, with no router or state library

**Status.** Accepted in steps 1.5 and 1.6. D12 moved the selected member and
the members page into the URL in step 3.2, and D15 moved the server state to
TanStack Query in step 3.5.

**Context.** The brief starts without Redux and with React's own tools, and
the MVP has two views: the members and one member's details.

**Decision.** `App` holds the selected member and the members page in
`useState`, so going back keeps the page. Each view loads its data in a
`useEffect` and models its state as a union of loading, loaded, and failed,
ignoring answers that arrive after it changed. Creating a member reloads the
list through a key.

**Consequences.** There were no URLs per view, so a reload showed the members
list again, until D12.

## D7. Test with fake API functions, next to the code

**Status.** Accepted in step 1.8.

**Context.** The brief asks for TDD and for component and interaction tests of
user-visible behavior.

**Decision.** Tests sit next to their code as `*.test.ts` and `*.test.tsx`.
Component tests pass fake functions for the API calls, which return or reject
with the client's own values and errors, instead of mocking the network with
a library. The client's own tests pass a fake `fetch`.

**Consequences.** The tests need neither the API nor configuration, and they
check what a user sees. The contract with the real API is not checked by
these tests; the API's request files and OpenAPI document cover its side.

## D8. Show only what the API confirms

**Status.** Accepted in step 1.7.

**Context.** The brief says the client must not assume a request succeeded
until the backend confirms it, and that the backend enforces every rule.

**Decision.** No optimistic updates: the form shows the new member, and the
list includes it, only after the API answers with it. The form disables
itself while a request is pending. Validation errors appear on their fields
through each error's `source.pointer`; other errors appear as a short reason
from `describeError`. Client-side checks only help the user and never replace
the API's.

**Consequences.** Every write shows a pending state, and the ledger views of
section 4 follow the same rule.

## D9. Deploy as an assets-only Cloudflare Worker

**Status.** Accepted in steps 2.1 and 2.2.

**Context.** The brief suggests Cloudflare Pages, but on 2026-12-02 the
dashboard offered only Workers for a Git repository.

**Decision.** `wrangler.jsonc` declares an assets-only Worker serving `dist`
with single-page-application fallback. Workers Builds builds and deploys
every push to `main`; the free plan fits. `docs/DEPLOYMENT.md` records the
details. Since step 3.4, GitHub Actions deploys instead (D14).

**Consequences.** There is no Worker script; one could later add server logic.

## D10. Keep the demo private behind Cloudflare Access

**Status.** Accepted in step 2.5.

**Context.** The deployed API lets anyone read every member's email and
create members, with no rate limiting.

**Decision.** Cloudflare Access lets only members of the Cloudflare account
reach the site, its previews included. It hides the interface; it does not
protect the API, which any HTTP client still reaches.

**Consequences.** The API's section 7 adds sign-in and authorization (its
D42), and Access stays until the public demo of the web client's step 14.1.
A custom domain needs its own Access application (step 5.1).

## D11. Follow the project's engineering principles in a React client

**Status.** Accepted in step 3.1.

**Context.** The API's documents already define the project's architecture
and principles: clear boundaries, explicit interfaces, domain language, tests
first, clean code, and current documentation. The client needs to state what
they mean in React.

**Decision.** In this client it means:

- **Boundaries.** `src/api/` is the boundary with the outside world (D4);
  `config.ts` the one place that reads configuration (D3); components only
  render and handle interaction.
- **Interfaces.** Components declare the API functions they need as props, the
  client's counterpart of the backend's ports, so they are tested with fakes
  and do not know the client exists.
- **Domain language.** Types and components use the API's terms, such as
  members, wallets, accounts, and currencies, and later transactions and
  partners.
- **Errors.** Failures are typed values, and every view shows loading, empty,
  and error states explicitly.
- **Tests first.** Each step starts from a failing test of visible behavior
  (D7).
- **Small, readable modules.** One component per file, with pure helpers,
  such as `formatBalances`, apart from the components.
- **Documentation.** This document, the architecture, the roadmap, and the
  deployment guide stay current with each change, free of markdownlint errors.

**Consequences.** New sections follow the same shape: functions of the API
client passed to views, union states, and tests with fakes.

## D12. Organize one app in sections per role with React Router

**Status.** Accepted in step 3.2.

**Context.** The roadmap first planned one app per audience: partners,
operators, and members. The API's D42 gives people one identity with roles
and one sign-in, so a user with several roles would have had to switch apps.
The MVP also kept its view in state, so a reload or a shared link lost it.

**Decision.**

- One app with a section per role, each under its own path: `/partner` now,
  and `/operator` and `/wallet` when their API sections start. `/` opens the
  Partner section until sign-in chooses the section from the user's roles
  (step 5.3). A navigation lists the sections, and an unknown path shows a
  not-found page.
- React Router, in its declarative mode: `BrowserRouter` in `main.tsx`,
  `Routes` in `App` and in each section. Its data mode, with loaders and
  actions, is left out until step 3.5 decides on server state.
- The URL holds what identifies a view: `/partner?page=2&size=10` for a page
  of members and `/partner/members/:id` for a member. Going back from a member
  returns to the page the user came from, or to the first one when the member
  was opened by its URL.
- Each section lives in `src/sections/` and passes the API client's functions
  to the components, as before (D4, D11).

**Reason.** One sign-in for several roles needs one app, and sections keep
each role's views apart without the cost of several builds and deployments.
URLs make every view reloadable and shareable. React Router is the router the
brief names; its declarative mode is enough for views that already load their
own data.

**Consequences.**

- The Worker already answers every path with `index.html` (D9), so deep links
  work in production.
- Section 5 guards each section's routes by role, and the Operator and Wallet
  sections add their own routes.

## D13. Lint and format with Biome

**Status.** Accepted in step 3.3.

**Context.** The roadmap planned ESLint and a formatter. The project uses
TypeScript 7, the compiler rewritten in Go, which ships no JavaScript API;
`typescript-eslint`, which ESLint needs to read TypeScript, supports only
TypeScript below 6.1.

**Decision.**

- Biome, pinned to an exact version, lints and formats TypeScript, JSX, and
  JSON with one configuration, `biome.json`. It parses TypeScript itself, so
  it does not depend on the compiler. Markdown stays with markdownlint.
- Its recommended rules apply, with its React and test domains, and its
  organize imports action. The formatter follows the code's existing style:
  two spaces, single quotes, no semicolons, trailing commas, and 110 columns.
- Tests may use non-null assertions, since their indexes into mock calls are
  known; application code checks instead, as `main.tsx` does for its root
  element.
- An intentional exception is a `biome-ignore` comment with its reason, such
  as the reload key of `MemberList`.
- `npm run quality` runs `biome check`, `tsc -b`, and the tests; CI runs the
  same command (step 3.4).

**Reason.** Biome works with TypeScript 7 today, replaces two tools with one,
and runs in milliseconds. Oxlint with Prettier would also work, with two
tools to configure; ESLint would need a second, older TypeScript only for
linting, which could disagree with the compiler.

**Consequences.**

- Biome has no type-aware rules, such as floating promises; `tsc` with strict
  options remains the type check.
- Adopting the formatter reformatted the code once, in this step.
- If `typescript-eslint` supports TypeScript 7 later, ESLint can be
  reconsidered.

## D14. Check and deploy from one GitHub Actions workflow

**Status.** Accepted in step 3.4. Replaces the deployment by Workers Builds
of D9.

**Context.** Workers Builds built and deployed every push to `main`, without
running the tests or the linter, and could not wait for a GitHub check. A
separate workflow that only checked would have let a failing commit reach
production anyway. The API already deploys from a job that needs its checks.

**Decision.**

- One workflow, `.github/workflows/quality.yml`. Its `quality` job runs on
  every push to `main` and every pull request: `npm ci`, `npm run quality`,
  markdownlint on the documentation, and the build.
- Its `deploy` job runs only on a push to `main`, after `quality` passes. It
  builds the site with `.env.production` and runs `npx wrangler deploy`, with
  the Wrangler version pinned in `package.json`. A concurrency group runs one
  deployment at a time, without cancelling one that started.
- Wrangler authenticates with the repository secrets `CLOUDFLARE_API_TOKEN`,
  a token with the "Edit Cloudflare Workers" permissions, and
  `CLOUDFLARE_ACCOUNT_ID`.
- Workers Builds is disconnected from the repository, so each push deploys
  once.

**Reason.** Nothing reaches production without passing the tests and the
linter, the frontend and the API follow the same flow, and GitHub's runners
started faster than Workers Builds, whose environment once took minutes to
start.

**Consequences.**

- The branch preview URLs of Workers Builds are gone; `wrangler versions
  upload` could bring them back for pull requests if they are needed.
- The token is a credential: it lives only in GitHub's secrets, and rotating
  it means replacing that secret.
- At first the repository accepted direct pushes to `main`, so a failing check
  showed only after the push. D16 now requires a pull request that passes
  `quality`.

## D15. Keep server state in TanStack Query

**Status.** Accepted in step 3.5. Replaces the effects and state of D6 for
data from the API.

**Context.** Each view loaded its data in a `useEffect`, kept it in
`useState`, and ignored late answers with a flag; creating a member reloaded
the list through a key passed down from its section. The ledger of section 4
writes and must then refresh the balance, the history, and the dashboard,
sign-in adds the current user to every view, and section 9 refreshes data on
real-time events. Doing that by hand would grow a cache of our own.

**Decision.**

- TanStack Query holds the data of the API. Reads use `useQuery` with a key
  from `queryKeys` in `src/queries/keys.ts`, and a function of the API client
  as the query function, so the client, its types, and its errors stay as
  they are (D4).
- Writes use `useMutation`. After the API confirms one, the section
  invalidates the keys it changes, such as every page of members after a
  creation, and the views refetch. No optimistic updates: the app still shows
  only what the API confirms (D8).
- `createQueryClient` in `src/queries/queryClient.ts` sets the policy: a read
  is retried once after a network failure, an answer of the API is final,
  and a write is never retried on its own, since the idempotency keys of
  step 4.2 decide when retrying is safe.
- `main.tsx` provides one client to the app. Tests render with a fresh client
  that never retries, through `renderWithQueries`, and keep passing fake API
  functions (D7).
- React Router stays in its declarative mode; its loaders and actions are not
  used.

**Reason.** Caching, invalidation after writes, deduplication, and races are
what TanStack Query is built for, and the brief names it. The views keep
deciding what to show; the library decides when to fetch.

**Consequences.**

- Views render from a query's `isPending`, `isError`, and `data` instead of
  their own union states; the not-found state of a member is a 404 error.
- Data seen once is shown from the cache while it refetches, for example when
  going back to a page of members.
- The bundle grows by about 35 kB, 10 kB compressed.

## D16. Merge into main only through pull requests that pass CI

**Status.** Accepted in step 3.6; amended in step 11.8, which shows a pull
request's checks in the issue it closes.

**Context.** Since D14 the deployment waits for `quality`, but commits were
pushed straight to `main`, so a commit that broke the tests or the linter
still landed there. The API merges only pull requests that pass its checks.

**Decision.** A repository ruleset, "main: pull requests that pass CI", the
same as the API's, protects the default branch:

- changes arrive through pull requests, merged only by squash, with no
  required approvals, since one person works on the project;
- the `quality` check must pass;
- `main` cannot be deleted or force-pushed.

The repository allows auto-merge and deletes merged branches. Each ticket has
its branch, such as `rm-4-1`, and its pull request, merged automatically when
`quality` passes; the push to `main` that the merge creates deploys it (D14).

Since step 11.8, as the API's step 11.23 does, the `Checks comment` workflow
keeps one comment in the issue that a pull request closes with `Closes #N`,
rewritten each time a run of `Quality` is requested or completes: every job of
the pull request's head commit and, after the merge, of `main`, the deploy
included, with its outcome and link. It runs on `workflow_run`, so from the
default branch's copy of itself, checks out only `.github/scripts`, never the
pull request's code, and writes with the workflow's own token.

**Reason.** `main` stays green and deployable, both repositories follow one
flow, and each change keeps its pull request with its checks and its ticket.

**Consequences.** A change waits about a minute for CI before it reaches
`main`; the merge creates one squashed commit per pull request.

## D17. Send one idempotency key per user intent

**Status.** Accepted in step 4.2.

**Context.** The API requires an `Idempotency-Key` header on every points
movement and applies a movement once per key; a repeated key with another
request answers `422` `idempotency_key_reused` (the API's D28). A client that
made a new key on each click would apply a retried earn twice, and one that
kept a key forever would be refused its next movement.

**Decision.**

- The API client's `earnPoints` and `redeemPoints` take the key as a required
  argument and send it in `Idempotency-Key`; other requests send none.
- `useIntentKey` holds a random UUID per form. Retries of a submission, such
  as after a network error, reuse it; the form calls `renew` once the intent
  is settled, after a success or when the user changes the movement.
- Mutations stay without automatic retries (D15); the user retries, with the
  same key.

**Reason.** The key belongs to what the user means to do, not to a request,
so only the form knows when an intent starts and ends.

**Consequences.**

- Step 4.3's form uses `useIntentKey` and renews the key on success and when
  its fields change.

## D18. Mirror the API's catalog of reversal reasons

**Status.** Accepted in step 4.4.

**Context.** A reversal requires a reason code from the API's catalog (its
D32): `refund`, `reward_not_delivered`, `correction`, `fraud`, and `other`.
The API has no endpoint that lists them, and a free-text field would let the
user type a code the API rejects with `unknown_reason`.

**Decision.** `api/types.ts` holds the codes as `REVERSAL_REASONS`, and the
reversal form offers them in a select with readable names. An unknown code in
a stored transaction is shown as is.

**Reason.** The API's D32 never renames or deletes a reason, so the copy can
only fall behind when a reason is added, never become wrong.

**Consequences.** A reason added to the API needs a change here too, or an
endpoint of reasons that the form reads instead.

## D19. Keep the session in the API's cookie and its user in the query cache

**Status.** Accepted in step 5.2; amended in step 11.1.

**Context.** The API signs people in with magic links and keeps the session
in an `HttpOnly` cookie on `api.loyalty-engine.tolbier.com`, with a CSRF token
for cookie requests that change state (API D42, D44). The app needs to know
who is signed in, send the cookie, and send the CSRF token.

**Decision.**

- The client sends every request with `credentials: 'include'`. The app never
  stores a token of its own: no `localStorage`, no JavaScript-readable cookie.
- The current user and the CSRF token are server state in the query cache,
  under `queryKeys.session`, read from `GET /api/v1/me`, where a `401` means
  signed out. Signing in and out write that entry directly.
- `/sign-in` serves both the request form and the emailed link. The link's
  token is read from the fragment and removed from the address before it is
  sent, and a ref keeps StrictMode from sending it twice. Until step 11.1 it
  was read only when the page mounted, so a link pasted into the address bar
  of the open page, which changes only the fragment and reloads nothing, did
  nothing. Since then `useLinkToken` reads it whenever the fragment changes,
  and its ref keeps the token last sent, so each token is sent once; the
  email verification page uses it too.

**Reason.** An `HttpOnly` cookie keeps the session out of reach of scripts,
and keeping the user with the rest of the server state needs no second store.
A link works once, so sending its token twice would sign in and then show the
second request's error.

**Consequences.**

- A reload reads `/me` again before the bar shows the user.
- Step 5.3 decides the sections from `session.user.roles` in the same cache
  (D20).
- Since the API scopes the ledger to the user's partner (API D45), it checks
  the CSRF token on every write with the cookie, not only signing out. The
  API client keeps the token of the last session it read in memory and sends
  it on every write; the cache still holds the session for the views.

## D20. Open each section to its roles from the session

**Status.** Accepted in step 5.3.

**Context.** Each role works in its own section (D12), and the session in the
query cache carries the user's roles (D19). The API knows only the `operator`
role until its step 7.6 adds `partner_user`, and the Operator section arrives
with step 6.1.

**Decision.**

- `sections/access.ts` lists each section with the roles that open it. The
  Partner section opens to `partner_user` and, until the Operator section
  exists, to `operator`.
- Every section's route renders inside `SectionGuard`: it waits for the
  session, sends a visitor without one to `/sign-in`, and shows *Section not
  available* to a user whose roles do not open it. The navigation lists only
  the sections the user may open.
- `/` opens the user's first section, and signing in goes there, so the role
  decides where the user lands. A user without sections is told so.

**Reason.** One list of sections and roles keeps the navigation, the guards,
and the landing page consistent. Letting operators into the Partner section
keeps the demo usable with the only role the API has today; a strict mapping
would have left every user without a section until the API's step 7.6.

**Consequences.**

- The guards hide views; they do not protect data. The API's step 7.9 rejects
  unauthenticated requests on its endpoints.
- Step 6.1 adds the Operator section to the list, first, and operators keep
  the Partner section (D22).

## D21. End the session's data with the session

**Status.** Accepted in step 5.6.

**Context.** Since the API's step 7.6 each user reaches only their partner's
data (API D45), but the query cache kept members, programs, and API keys after
signing out, so the next user of the tab could see the previous partner's
data until a refetch. And when a session expired, its next request answered
`401`, which the views showed as an error instead of asking to sign in.

**Decision.**

- `replaceSession` drops every query but the session's, then stores the new
  session or `null`. Signing in, signing out, and an expired session use it.
- The query client's `QueryCache` and `MutationCache` treat a `401` of a
  signed-in user's request, other than reading the session, as an expired
  session. The section's guard then sends the user to `/sign-in`.
- `renderWithQueries` uses the app's `createQueryClient`, so the tests run
  these rules.

**Reason.** One place that replaces the session keeps every view's data tied
to it, without each view knowing about sessions. Dropping the queries, rather
than invalidating them, never shows stale data of another partner.

**Consequences.**

- A user whose session expires loses the form they were filling, and signs in
  again.
- A visitor's `401`, such as reading `/me` signed out, changes nothing.

## D22. Give operators their own section and keep the Partner one

**Status.** Accepted in step 6.1.

**Context.** The API's step 7.10 gives operators read-only views of every
partner and every member (API D49), while its partner routes still act for
the demo partner when an operator calls them (API D48).

**Decision.**

- `sections/access.ts` lists the Operator section first, open to `operator`,
  so an operator lands on it; the Partner section stays open to operators.
- The section has its own navigation, *Partners* and *Members*: each list is
  paginated from the URL, as the members of the Partner section are, and each
  row opens its details. A member's enrolments open their partner.
- Its cache keys live under `['operator']`, apart from the partner-scoped
  `['members']`, since the two sections show different data for one member.

**Reason.** Keeping the Partner section lets an operator still try the ledger
actions on the demo partner, which the read-only views cannot do. Listing the
Operator section first makes the platform view the operator's start.

**Consequences.**

- When an operator can choose a partner, the Partner section will act for it
  instead of the demo partner.

## D23. Put the partner an operator manages in the URL and the cache keys

**Status.** Accepted in step 6.4.

**Context.** Since the API's step 7.17 an operator acts for the partner named
by `X-Partner-Id` on the partner routes (API D52). The web client had to let
them choose one, show whom they act for, and never show one partner's data
for another. The demo partner as the operator's default is meant to go.

**Decision.**

- **A path, not a setting.** The Partner section for a partner an operator
  manages lives at `/operator/partners/:id/manage`, opened by *Manage as* in
  the partner's details. Without a chosen partner there is no such page, so
  the choice is never missing, stale, or shared between tabs.
- **A scoped client.** `api.forPartner(id)` returns the same operations with
  `X-Partner-Id`, sharing the session's CSRF token; the section receives it
  as any client.
- **Scoped cache keys.** A partner's data is cached under `['partner',
  scope]`, `own` or the managed partner's id, which `PartnerScope` provides
  and `usePartnerKeys` reads, so switching partners never shows the previous
  one's data.
- **A notice.** *Acting for* and the partner's name stay above the section,
  with *Change partner*.

**Reason.** The URL keeps the choice through reloads, links, and going back,
and becomes the only way in when the API requires a partner. Scoping the keys
instead of clearing the cache keeps each partner's data when the operator
returns to it.

**Consequences.**

- D22's consequence is met: the Partner section acts for a chosen partner.
- At `/partner` an operator still acts for the demo partner until the API
  requires a partner; then the client stops offering it to operators.

## D24. Keep operators out of the Partner section

**Context.** At `/partner` an operator acted for the demo partner (D22, D23),
and the API now answers `400` `partner_required` to an operator who names no
partner (API D60).

**Decision.** The Partner section at `/partner` opens to the `partner_user`
role only. An operator manages a partner only from the Operator section, at
`/operator/partners/:id/manage`, and `PartnerSection` loses its
`managesPartner` flag, since everyone who sees it manages the partner.

**Reason.** An operator never acts for a partner they did not choose, and the
section never shows an operator requests that the API refuses.

**Consequences.**

- D23's consequence is met: the client no longer offers `/partner` to
  operators.
- An operator who opens `/partner` sees *Section not available*.

## D25. Style the app with its own tokens, following the system's theme

**Context.** The views had semantic, accessible HTML and no styles, and the
roadmap's section 7 gives the app a visual design.

**Decision.**

- The app has its own CSS on custom properties, without a component library
  or a utility framework: design tokens in `styles/tokens.css` and base
  styles in `styles/base.css`, with a sober, neutral look and one indigo
  accent.
- A light and a dark palette: the system's preference chooses by default,
  and the user may force either with a *Theme* select, kept in
  `localStorage` and applied as `data-theme` on `<html>`, before the first
  paint by an inline script in `index.html`.
- The logo is an SVG drawn with the tokens' colors on a transparent
  background.
- A test checks the WCAG AA contrast of the tokens in both palettes.

**Reason.** Custom properties keep the markup unchanged and accessible, add
no dependency, and switch palettes without duplicating styles; testing the
contrast keeps it from regressing as colors change.

**Consequences.**

- The dark palette's tokens appear twice in `tokens.css`, for the system's
  preference and for the user's choice; the test checks they match.
- The later steps of section 7 style the components on these tokens only.

## D26. Check accessibility with axe in the component tests

**Context.** The app aims to be usable with the keyboard alone and with a
screen reader, and section 7 changed the markup of many views.

**Decision.** The tests run `axe-core` directly, a development dependency,
on the main views of each section and on the sign-in page, and expect no
violation. Its contrast rule stays off in jsdom, which computes no styles;
`tokens.test.ts` checks the contrast. A *Skip to content* link leads past
the header.

**Reason.** axe catches missing names, roles, and landmarks on every change,
in the suite that already runs in CI, with no browser; a wrapper library
would add a dependency for one small helper.

**Consequences.**

- A new main view adds its path to the axe checks in `App.test.tsx`.
- axe does not replace a review with the keyboard and a screen reader, which
  stays manual.

## D27. Read the repository link from the build, and keep the API's values out

**Status.** Accepted and implemented in step 11.4.

**Context.** Step 11.3 listed the constants of the code in
[the configuration](CONFIGURATION.md). The header's link to the repository
names this deployment's source, which a fork changes. The messages after a
sign-in or verification link said that it works within 15 minutes, a value
that the API configures since its step 11.9 (API D70).

**Decision.**

- `VITE_REPO_URL` sets the link, read and validated in `config.ts` as
  `VITE_API_BASE_URL` is: an `https` URL, or the project's repository when
  unset or empty. The `.env` files leave it unset.
- The messages say that the link works once, for a limited time, without a
  number; the email states the value in force.
- The rest of the constants stay in the code. Those that mirror the API's
  limits follow it from `GET /api/v1/settings` in step 11.5.

**Reason.** A `VITE_` variable suits what changes per build, such as the
deployment's source. A value that the API decides would drift if the client
configured it too, so the client states no number it cannot know.

**Consequences.**

- A fork links its repository with one variable and a build.
- A wrong `VITE_REPO_URL` stops the page on load, like a wrong API URL.

## D28. Follow the API's limits from its settings

**Status.** Accepted and implemented in step 11.5.

**Context.** The client repeated three limits of the API: an import file's
size, stated with its lines under the file field, and the largest page, used
to read the partners of a filter, the programs, and the failed rows of an
import whole. Since API step 11.9 the API configures them, and since API step
11.12 it publishes them in `GET /api/v1/settings` for any authenticated caller
(API D71). A configured value made the client reject files that the API took,
or fail the requests of the lists read whole.

**Decision.**

- `getSettings` reads the resource and keeps only the limits that the client
  follows: `imports.maxBytes`, `imports.maxLines`, and `pagination.maxSize`.
- The query `['settings']` holds them, never stale: they change only with the
  API's configuration, so a reload reads them again.
- The import form checks the size and writes its hint from them. Until they
  load, or if they fail, it states no limit and leaves the checks to the API,
  which makes them anyway.
- A list read whole asks for the first page of `pagination.maxSize`:
  `largestPage` gives it to the filters' partners and to the download of the
  failed rows, and `useWholeList` to `listPrograms`, which now takes the page
  as the other lists do.

**Reason.** The API decides these values; reading them where it publishes them
keeps one source and needs no new build when the API changes one. Leaving the
check to the API when they are unknown keeps the form usable, since the
client's check only spares an upload.

**Consequences.**

- A signed-in page makes one more request, once.
- The lists read whole wait for the settings, which come before their first
  page.
- The views take `getSettings` as a prop, as they take the other API
  functions, and their tests give the limits that they check.

## D29. Name every test after the roadmap step that last changed it

**Status.** Accepted and implemented outside the roadmap, with the API's
ticket that renamed its tests from `[RM_X_Y]` to `[BE_X_Y]`.

**Context.** Tickets, commits, and pull requests use `[FE_X_Y]`, but of the
420 tests only 3 named a step. The API names each test after its step, so a
failing test there leads to the step, its ticket, and its commit.

**Decision.**

- Every test name starts with `[FE_X_Y]`: the step of the last roadmap commit
  that changed what the test checks. Development documents the rule.
- The existing names were prefixed from the history with `git blame`, which
  skips the commits outside the roadmap (`docs:`, `build:`, `[FE]`), and
  ignores whitespace and step 3.3's formatting with Biome.
- Changes that only adapt a test also keep its step: a line that the same
  commit removed elsewhere, give or take a renamed helper (`fakeApi` to
  `partnerApi`, `render` to `renderWithQueries`), and new arguments with a
  neutral value, such as `getSettings`, `onAuditLog`, an empty `filter`, or a
  `demoFailureRate` of 0.
- Within each `describe` block, runs of consecutive tests are ordered by step,
  keeping the order of the tests of one step. No test leaves its block, so
  its setup does not change.

**Reason.** The step that last changed a check says where its behavior comes
from; relabelling a test for an adapted call would hide that. The API keeps
the step of its mechanically changed tests for the same reason.

**Consequences.**

- A test's step comes from judgment on old diffs; a wrong one is fixed like
  any name, in the step that next changes the test.
- Tests of one step are not always together in a file: setup between them,
  such as a `beforeEach`, or a nested `describe`, keeps its place.

## D30. Send security headers generated by the build

**Status.** Accepted in step 11.7.

**Context.** The site sent no security headers: any page could frame it,
nothing limited an injected script, and the browser could guess a file's
type. CI did not run `npm audit`, so a vulnerable dependency went unnoticed
until someone ran it by hand. Cloudflare Workers assets sends the headers of
a `_headers` file in the assets directory, also with the single-page
fallback, and does not serve the file itself.

**Decision.** The build writes `dist/_headers`, one rule for `/*`:

- A Content Security Policy that loads scripts, styles, images, and the rest
  from the site's own origin, runs one inline script, the theme script of
  `index.html` (D25), by its SHA-256, and allows requests to the site and the
  API only. Objects, a `base` element, and forms to other origins are refused,
  and no page may frame the app (`frame-ancestors 'none'`).
- `X-Frame-Options: DENY`, for browsers without `frame-ancestors`;
  `Strict-Transport-Security: max-age=31536000`;
  `X-Content-Type-Options: nosniff`; and
  `Referrer-Policy: strict-origin-when-cross-origin`.

A Vite plugin, `build/securityHeaders.ts`, emits it when the build ends,
from the built `index.html` and `VITE_API_BASE_URL`, and fails the build when
the variable is not set. The `quality` job runs `npm audit --audit-level=high`
after installing the dependencies.

**Reason.** A static `public/_headers` would repeat the API's address, which
already lives in `.env.production`, and the theme script's hash, which
changes with any edit to it: generated, the policy follows both. The
application needs nothing else: React sets its `style` props through the DOM,
which the policy allows; the import example and the failed rows download from
`data:` and `blob:` links, which the policy does not govern; and the other
links, such as the repository's, are navigations.

**Consequences.**

- A new inline script, external style, font, or API host needs the plugin to
  allow it, or the browser refuses it; the browser's console names the
  directive.
- `npm run dev` does not send the headers: they hold only for the built site,
  as `npx wrangler dev` shows locally.
- A high or critical advisory in a dependency fails the `quality` check until
  the dependency is updated.
