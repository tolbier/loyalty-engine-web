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
  main.tsx        renders App with the configured API client
  config.ts       reads and validates VITE_API_BASE_URL
  App.tsx         the layout, the sections' navigation, and their routes
  api/
    client.ts     URLs, headers, and the request flow
    jsonApi.ts    parsers from JSON:API documents to the client's types
    types.ts      Member, Wallet, Account, Collection, Page, Health
    errors.ts     ApiError, NetworkError, ResponseFormatError
  sections/       one folder of routes per role: PartnerSection today
  components/     the views and their pure helpers
  test/setup.ts   jest-dom matchers and cleanup for the tests
```

```mermaid
flowchart TD
  Main[main.tsx] --> Client[api/client.ts]
  Main -->|BrowserRouter| App[App.tsx]
  Client --> Config[config.ts]
  Client --> Parsers[api/jsonApi.ts]
  App -->|API client| Sections[sections]
  Sections -->|API functions as props| Views[components]
  Views --> Types[api/types.ts and errors.ts]
```

Only `src/api/` knows the API's URLs and documents (D4). Sections receive the
client from `App`, and components the API functions they use as props, so
they never import the client.

## Routes

The app has one section per role, each under its own path (D12). Only the
Partner section exists.

| Path | Shows |
| --- | --- |
| `/` | Redirects to `/partner` |
| `/partner` | The member form and the first page of members |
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
| `MemberForm` | The member creation form, with errors on their fields | `createMember` |
| `MemberList` | A page of members with their points, and navigation | `listMembers` |
| `Pagination` | Previous and next, from the collection's links | None |
| `MemberDetails` | A member, their wallets, and balances, or not found | `getMember`, `listMemberWallets` |
| `WalletList` | Each wallet's balances per currency | None |

`PartnerSection` shows the members view, the form and the list, at
`/partner`, and a member's details at `/partner/members/:id`. The page of
members comes from the URL, and a member's details go back to it.

## Data flow

A view calls its API function in an effect when it mounts or its input, such
as the page in the URL, changes, and renders a state that is
loading, loaded, or failed, ignoring answers that arrive after it changed.

```mermaid
sequenceDiagram
  participant View as Component
  participant Client as API client
  participant Api as API
  View->>View: state = loading
  View->>Client: listMembers(page)
  Client->>Api: GET /api/members?page[number]&page[size]
  Api-->>Client: JSON:API document or error document
  alt success
    Client-->>View: Collection of Member
    View->>View: state = loaded
  else error
    Client-->>View: ApiError, NetworkError, or ResponseFormatError
    View->>View: state = failed, with describeError
  end
```

A write follows the same flow: the form disables itself while pending, and
the list reloads only after the API returns the created member. A validation
error's `source.pointer` places its message on the field.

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
Component tests use fake API functions, and the client's tests a fake `fetch`
(D7), so `npm test` needs neither the API nor configuration.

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

[The deployment guide](DEPLOYMENT.md) records the settings.
