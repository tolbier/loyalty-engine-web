# Architecture

This document describes the current structure of the web client. It describes
what is implemented; the [roadmap](REQUIREMENTS.md) holds what is planned, and
[the decisions](DECISIONS.md) why.

## Overview

The client is a static React application. It runs in the browser, talks to
the Loyalty Engine API over HTTP with JSON:API, and shows only what the API
confirms (D8).

```mermaid
flowchart LR
  Browser[Browser] -->|HTTPS, Cloudflare Access| Worker[Cloudflare Worker, static assets]
  Browser -->|JSON:API over HTTPS, CORS| Api[loyalty-engine-api on Fly.io]
```

The Worker only serves the built files (D9); the browser calls the API
directly. Cloudflare Access guards the site, not the API (D10).

## Modules

```text
src/
  main.tsx        renders App with the API client, the query client, and the router
  config.ts       reads and validates VITE_API_BASE_URL
  App.tsx         the layout, the sections' navigation, and their routes
  api/
    client.ts     URLs, headers, and the request flow
    jsonApi.ts    parsers from JSON:API documents to the client's types
    types.ts      Member, Wallet, Account, Collection, Page, Health
    errors.ts     ApiError, NetworkError, ResponseFormatError
  queries/        the query client's policy and the cache keys of the API's data
  sections/       one folder of routes per role: PartnerSection today
  components/     the views and their pure helpers
  test/           jest-dom setup, and renderWithQueries for component tests
```

```mermaid
flowchart TD
  Main[main.tsx] --> Client[api/client.ts]
  Main -->|QueryClientProvider, BrowserRouter| App[App.tsx]
  Main --> QueryClient[queries/queryClient.ts]
  Client --> Config[config.ts]
  Client --> Parsers[api/jsonApi.ts]
  App -->|API client| Sections[sections]
  Sections -->|API functions as props| Views[components]
  Views -->|useQuery, useMutation| Keys[queries/keys.ts]
  Views --> Types[api/types.ts and errors.ts]
```

Only `src/api/` knows the API's URLs and documents (D4). It calls the resources
under `/api/v1` and the health check at `/api/health`, which the API keeps
unversioned. Sections receive the
client from `App`, and components the API functions they use as props, so
they never import the client.

## Routes

The app has one section per role, each under its own path (D12). Only the
Partner section exists.

| Path | Shows |
| --- | --- |
| `/` | Redirects to `/partner` |
| `/partner` | The overview, the member form, and the first page of members |
| `/partner?page=2&size=10` | That page of members |
| `/partner/members/:id` | A member's details, wallets, and balances |
| Any other path | A not-found page with a link to the Partner section |

```mermaid
flowchart TD
  Root["/"] -->|redirect| Partner["/partner?page&size"]
  Partner -->|select or create a member| Member["/partner/members/:id"]
  Member -->|back| Partner
  Unknown["unknown path"] --> NotFound[not-found page]
```

A navigation above the routes links each section and marks the current one.

## Views

| Component | Shows | API call |
| --- | --- | --- |
| `ApiStatus` | Whether the API is available | `getHealth` |
| `Dashboard` | The number of members and the latest five, newest first | `listMembers` |
| `MemberForm` | The member creation form, with errors on their fields | `createMember` |
| `MemberList` | A page of members with their points, and navigation | `listMembers` |
| `Pagination` | Previous and next, from the collection's links | None |
| `MemberDetails` | A member, their wallets, and balances, or not found | `getMember`, `listMemberWallets` |
| `WalletList` | Each wallet's balances per currency | None |
| `TransactionForm` | The form to earn or redeem points in a wallet | `earnPoints`, `redeemPoints` |
| `TransactionHistory` | A page of a wallet's transactions, and the reversal form | `listWalletTransactions`, `reverseTransaction` |

`PartnerSection` shows the members view, the overview, the form, and the
list, at `/partner`, and a member's details at `/partner/members/:id`. The
page of members comes from the URL, and a member's details go back to it.

The overview shows only what the API exposes, the number of members and the
latest ones; the points activity waits for the API's partner summary (steps
7.11 of the API and 5.7). The API lists members in their order of insertion,
so the overview reads the last page of five, and the one before it when the
last holds fewer. Its keys are pages of `['members']`, so a new member
refreshes it.

## Data flow

TanStack Query holds the data of the API (D15). A view asks for its data with
`useQuery`, a key from `queryKeys`, and a function of the API client, and
renders whether it is pending, failed, or loaded. The cache answers when it
already has the key, and refetches when the key is invalidated.

| Key | Data | Function |
| --- | --- | --- |
| `['health']` | Readiness of the API | `getHealth` |
| `['members', 'page', page]` | A page of members | `listMembers` |
| `['members', 'one', id]` | A member | `getMember` |
| `['members', 'one', id, 'wallets', page]` | A page of a member's wallets | `listMemberWallets` |
| `['members', 'wallet', id, 'transactions', page]` | A page of a wallet's transactions | `listWalletTransactions` |

```mermaid
sequenceDiagram
  participant View as Component
  participant Cache as Query cache
  participant Client as API client
  participant Api as API
  View->>Cache: useQuery(['members', 'page', page])
  alt cached
    Cache-->>View: data, refetched in the background when stale
  else not cached
    Cache->>Client: listMembers(page)
    Client->>Api: GET /api/v1/members?page[number]&page[size]
    Api-->>Client: JSON:API document or error document
    Client-->>Cache: Collection of Member, or a typed error
    Cache-->>View: data or error
  end
```

A write uses `useMutation`: the form disables itself while pending, and after
the API returns the created member, the Partner section invalidates every key
under `['members']`, so the list refetches. A validation error's
`source.pointer` places its message on the field. A read is retried once
after a network failure; an answer of the API is final, and writes are never
retried on their own.

### Points movements

`earnPoints` and `redeemPoints` post a movement to a wallet with an
`Idempotency-Key`, and resolve with the transaction and the new balances of the
member accounts it touched. The key is one per user intent (D17): a form takes
it from `useIntentKey`, reuses it on the user's retries, and renews it once
the intent is settled.

`TransactionForm`, on a member's page when the member has wallets, earns or
redeems points in one of them. It accepts only positive whole amounts, fills the
currency from the wallet's first account, or leaves it to be typed until step
5.4 offers the partner's programs, disables itself while a request is pending,
and renews the key after a success or any change of the movement, so a retry
after a failure reuses it. A `422` shows next to its field by `source.pointer`,
such as `too_large` or `unknown_currency`, and `insufficient_balance` as a
message of the form. After a movement the Partner section invalidates every key
under `['members']`, so the balances refetch.

`TransactionHistory`, one per wallet on a member's page, lists the wallet's
transactions newest first, a page at a time, with the points each one put
into or took from the member, its reference, and its reversal reason. An earn
or a redemption has a Reverse button, unless a reversal of it is on the same
page. The reversal form asks for a reason from the API's catalog (D18) and an
optional reference, keeps one key per intent like the points form, and shows
`insufficient_balance`, `already_reversed`, and `not_reversible` as messages.
The history's key sits under `['members']`, so the invalidation after a
movement or a reversal refreshes balances and history together.

Balances and history change only from confirmed API responses: no view updates
them optimistically, a pending movement or reversal leaves them as they are, and
a failed one neither changes nor refetches them. Only the `onSuccess` of a
mutation invalidates `['members']`, and the views then show what the API
returns.

## Errors

| Error | When | Shown as |
| --- | --- | --- |
| `ApiError` | The API answers with an error document | Its status, or field messages for validation |
| `NetworkError` | No response: the API is down or CORS blocks the origin | "the API could not be reached" |
| `ResponseFormatError` | A response of an unexpected shape | "unexpected response" with its status |

## Configuration

`VITE_API_BASE_URL` comes from `.env.development` or `.env.production`, both
committed, and Vite embeds it at build time. `config.ts` fails on load when it
is missing or not an http(s) URL (D3).

## Tests

Vitest runs in jsdom with React Testing Library. Tests sit next to their code.
Component tests use fake API functions, rendered with `renderWithQueries`, a
fresh query client that never retries, and the client's tests a fake `fetch`
(D7, D15), so `npm test` needs neither the API nor configuration.

`src/ledger.test.tsx` runs the app with the real API client over a fake
`fetch`: an in-memory API that applies the API's idempotency rule. It covers
the ledger views end to end, including an earn that the API applies but whose
answer is lost, retried with the same `Idempotency-Key` and applied once.

| Case | Points form | Reversal |
| --- | --- | --- |
| Success | `ledger.test.tsx`, `TransactionForm.test.tsx` | `TransactionHistory.test.tsx`, `App.test.tsx` |
| Validation | Amount and `422` fields | Required reason |
| Insufficient balance | `ledger.test.tsx`, `TransactionForm.test.tsx` | `TransactionHistory.test.tsx` |
| Network failure | `ledger.test.tsx`, `TransactionForm.test.tsx` | `TransactionHistory.test.tsx` |
| Retry with the same key | `ledger.test.tsx`, over HTTP | `TransactionHistory.test.tsx` |
| Refresh only when confirmed | `App.test.tsx` | `App.test.tsx` |

## Code quality

Biome lints and formats the code, configured in `biome.json` to match its
style: two spaces, single quotes, no semicolons, and 110 columns (D13).
Markdown is left to markdownlint. `npm run quality` runs Biome, the type
check, and the tests.

## Continuous integration and deployment

The `Quality` workflow of GitHub Actions has two jobs (D14):

- `quality`, on every push to `main` and every pull request, installs the
  dependencies with `npm ci` on the Node.js of `.node-version`, then runs
  `npm run quality`, markdownlint on the documentation, and the build.
- `deploy`, only on a push to `main` and only after `quality` passes, builds
  the site and deploys it with `npx wrangler deploy` as an assets-only Worker,
  behind Cloudflare Access. One deployment runs at a time.

```mermaid
flowchart LR
  Push[push or pull request] --> Quality[quality: npm ci, npm run quality, markdownlint, build]
  Quality -->|push to main| Deploy[deploy: build, wrangler deploy]
  Deploy --> Worker[Cloudflare Worker]
```

A ruleset lets changes reach `main` only through squashed pull requests that
pass `quality` (D16), so every push to `main` is a merge that passed CI.

[The deployment guide](DEPLOYMENT.md) records the settings.
