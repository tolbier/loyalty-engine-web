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
  App.tsx         holds the selected member and the members page
  api/
    client.ts     URLs, headers, and the request flow
    jsonApi.ts    parsers from JSON:API documents to the client's types
    types.ts      Member, Wallet, Account, Collection, Page, Health
    errors.ts     ApiError, NetworkError, ResponseFormatError
  components/     the views and their pure helpers
  test/setup.ts   jest-dom matchers and cleanup for the tests
```

```mermaid
flowchart TD
  Main[main.tsx] --> Client[api/client.ts]
  Main --> App[App.tsx]
  Client --> Config[config.ts]
  Client --> Parsers[api/jsonApi.ts]
  App -->|API functions as props| Views[components]
  Views --> Types[api/types.ts and errors.ts]
```

Only `src/api/` knows the API's URLs and documents (D4). Components receive
the API functions they use as props, so they never import the client.

## Views

| Component | Shows | API call |
| --- | --- | --- |
| `ApiStatus` | Whether the API is available | `getHealth` |
| `MemberForm` | The member creation form, with errors on their fields | `createMember` |
| `MemberList` | A page of members with their points, and navigation | `listMembers` |
| `Pagination` | Previous and next, from the collection's links | None |
| `MemberDetails` | A member, their wallets, and balances, or not found | `getMember`, `listMemberWallets` |
| `WalletList` | Each wallet's balances per currency | None |

`App` switches between the members view (form and list) and a member's
details with plain state (D6). There is no router yet.

## Data flow

A view calls its API function in an effect, and renders a state that is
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

## Deployment

Each push to `main` builds the site with Workers Builds and deploys it as an
assets-only Worker, behind Cloudflare Access. [The deployment
guide](DEPLOYMENT.md) records the settings.
