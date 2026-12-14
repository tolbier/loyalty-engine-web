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
  config.ts       reads and validates VITE_API_BASE_URL and VITE_REPO_URL
  App.tsx         the layout, the sections' navigation, and their routes
  api/
    client.ts     URLs, headers, and the request flow
    parsers/      parsers from JSON:API documents to the client's types, one
                  module per capability, ledger, identity, operator,
                  webhooks, imports, and wallet, over shared.ts, the helpers they share
    types.ts      Member, Wallet, Account, Activity, Import, ImportRow, OperatorPartner, OperatorMember, MemberAccount, MemberMovement, Collection, Page, Health, ApiSettings, Session
    errors.ts     ApiError, NetworkError, ResponseFormatError
  queries/        the query client's policy, the cache keys of the API's data, and the API's settings
  sections/       the sections, the roles that open them, their guard, OperatorSection, PartnerSection, and WalletSection
  session/        the session of the API's cookie, its bar, the sign-in and email verification pages, and useLinkToken, which sends their links' tokens
  components/     the views and their pure helpers, and the Logo
  styles/         tokens.css, the design tokens of both palettes, base.css, layout.css, forms.css, tables.css, and feedback.css
  theme/          the user's theme preference and ThemeSelect
  test/           jest-dom setup, renderWithQueries, and the settings for component tests
```

```mermaid
flowchart TD
  Main[main.tsx] --> Client[api/client.ts]
  Main -->|QueryClientProvider, BrowserRouter| App[App.tsx]
  Main --> QueryClient[queries/queryClient.ts]
  Client --> Config[config.ts]
  Client --> Parsers[api/parsers]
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

The app has one section per role, each under its own path (D12). The
Operator section opens to operators, and the Partner section to partner users
and operators, who land on the Operator section first (D20, D22). Since step
9.1 the Wallet section opens to members (API D67); a user with several roles
sees every section of their roles in one session. Since step 9.3 a member adds
another email there, and the link the API sends to it opens `/verify-email`,
outside every section and without a session, which sends the token once,
drops it from the address, and refreshes the wallet's cache.

| Path | Shows |
| --- | --- |
| `/` | Redirects to the user's first section, to `/sign-in` without a session, or says no section is open |
| `/operator` | The home page, *Platform*: the platform's totals and every program's points, each opening its partner |
| `/operator/partners?page&size` | The onboarding form and every partner, a page at a time, with its programs and members |
| `/operator/partners/:id?transactions-page&transactions-size` | A partner's name, *Manage as*, and *Audit log*; its transactions, a page at a time; and its cards |
| `/operator/partners/:id/manage/*` | The Partner section for that partner, under the notice *Acting for* |
| `/operator/members` | Every member, with their partners and balances in every program, filtered by email with `?email=` and by partner with `?partner=` |
| `/operator/members/:id` | A member's enrolments, each opening its partner, and balances |
| `/operator/audit?partner=…&page&size` | The audit log, newest first, of every partner or of one; each entry's partner opens its details |
| `/operator/reconciliation` | The ledger's reconciliation: whether it is consistent, or every discrepancy |
| `/operator/operators` | The operators, with their status, last sign-in, and revocation; *Invite operator* |
| `/operator/operators/new` | The invitation of an operator by email |
| `/partner` | The overview, the member form, and the first page of members |
| `/partner?page=2&size=10` | That page of members |
| `/partner?transactions-page=2&transactions-size=10` | That page of the partner's transactions, apart from the members' page |
| `/partner/members/:id` | A member's details, wallets, and balances |
| `/partner/users` | The partner's users, and a form that invites a colleague |
| `/partner/api-keys/new` | A new API key's form, then its secret and curl examples |
| `/partner/api-keys/help` | The curl examples of the partner's API, with the key to fill in |
| `/wallet?page&size` | The member's balance in every program, the form that adds another email, and their history, newest first, a page at a time |
| `/sign-in` | The form that requests a sign-in link |
| `/sign-in#token=…` | The page an emailed link opens: it signs in and goes to `/` |
| `/verify-email#token=…` | The page an email verification link opens, without a session: it verifies the email and links to `/wallet` |
| Any other path | A not-found page with a link to `/` |

```mermaid
flowchart TD
  Root["/"] -->|operator| Operator["/operator"]
  Root -->|partner user| Partner["/partner?page&size"]
  Root -->|member| Wallet["/wallet?page&size"]
  Operator -->|select a program's partner| OperatorPartner["/operator/partners/:id"]
  Operator -->|Partners| Partners["/operator/partners?page&size"]
  Partners -->|select a partner| OperatorPartner
  OperatorPartner -->|Manage as| Manage["/operator/partners/:id/manage"]
  Manage -->|Change partner| Partners
  Partners -->|onboard a partner| OperatorPartner
  Operator -->|Members| OperatorMembers["/operator/members"]
  OperatorMembers -->|select a member| OperatorMember["/operator/members/:id"]
  OperatorMember -->|select an enrolment's partner| OperatorPartner
  Operator -->|Reconciliation| Reconciliation["/operator/reconciliation"]
  Operator -->|Audit log| Audit["/operator/audit?partner&page&size"]
  OperatorPartner -->|Audit log| Audit
  Audit -->|select an entry's partner| OperatorPartner
  Audit -->|select an entry's member| OperatorMember
  Root -->|no session| Request
  Root -->|no allowed section| NoSections[no sections message]
  Partner -->|no session| Request
  Partner -->|role not allowed| NotAvailable[section not available]
  Partner -->|select or create a member| Member["/partner/members/:id"]
  Partner -->|Users| Users["/partner/users"]
  Member -->|back| Partner
  Unknown["unknown path"] --> NotFound[not-found page]
  Email[emailed link] --> SignIn["/sign-in#token"]
  SignIn -->|signed in| Root
  Verification[verification link] --> Verify["/verify-email#token"]
  Verify -->|verified| Wallet
  SignIn -->|expired or used| Request["/sign-in: request a link"]
```

A navigation above the routes links the sections the user's roles open, marks
the current one, and is hidden without a session. `sections/access.ts` lists
each section with the roles that open it. `SessionGate` waits for the session
before rendering anything of the app, sends a visitor without one to
`/sign-in`, and shows an error when the API cannot say who is signed in.
`SectionGuard` uses it to open a section only to its roles, and shows *Section
not available* otherwise, so no section loads its data for a user it is not
for. The guards only decide what the app shows: the API's step 7.9 enforces
access on its endpoints, which until then still answer without a session.

## Views

| Component | Shows | API call |
| --- | --- | --- |
| `ApiStatus` | Whether the API is available | `getHealth` |
| `RepoLink` | The header's link to the project's GitHub repository | — |
| `OperatorPartnerList` | Every partner with its programs and number of members, a page at a time | `listAllPartners` |
| `OperatorPartnerDetails` | A partner's programs and number of members, or not found | `getAnyPartner` |
| `OperatorMemberList` | Every member with their partners, each opening its details, and balances in every program, a page at a time | `listAllMembers` |
| `MemberFilters`, `AuditFilters` | The *Filters* widget of the members' email and partner, and the audit log's partner, above its table | `listAllPartners` |
| `OperatorMemberDetails` | A member's balances and enrolments, each opening its partner, or not found | `getAnyMember` |
| `Overview` | The number of members, and a card per program with its points earned, redeemed, and outstanding | `getActivity` |
| `Transactions` | Every transaction of the partner, newest first, a page at a time, each naming its member by customer reference, which opens them, and name | `listTransactions` |
| `PageLayout` | A page's body and its side column of widgets | — |
| `EnrolmentForm` | *Enrol a customer*: customer reference, name, and email (API D46), with errors on their fields | `enrolMember` |
| `MemberList` | A page of members with their points, and navigation | `listMembers` |
| `Pagination` | Previous and next, from the collection's links | None |
| `MemberDetails` | A member, their wallets, and balances, or not found, and the points form in the partner's programs | `getMember`, `listMemberWallets`, `listPrograms` |
| `WalletList` | Each wallet's balances by program | `listMemberWallets`, `listPrograms` |
| `TransactionForm` | The form to earn or redeem points in a wallet, in a program of the partner | `earnPoints`, `redeemPoints` |
| `TransactionHistory` | A page of a wallet's transactions, and the reversal form | `listWalletTransactions`, `reverseTransaction` |
| `PartnerUsers` | The partner's users, oldest first, by email; a form that invites a colleague by email, says they will get an email to sign in, and reloads the list; a taken or invalid email shown on its field | `listPartnerUsers`, `inviteUser` |
| `ApiKeys` | The partner's API keys with their prefix, last use, addresses, and status; a link to create one; the addresses of an active key edited in its row; revocation after a confirmation; revoked keys hidden until *Show revoked*, then marked and deleted for good after a confirmation | `listApiKeys`, `revokeApiKey`, `archiveApiKey`, `setApiKeyAllowedIps` |
| `Operators` | The operators, oldest first, with their status, last sign-in, and when added; *Invite operator*; revocation after a confirmation, except of the signed-in operator, marked *You* | `listOperators`, `revokeOperator` |
| `NewOperator` | The invitation of an operator by email on its own page, with errors on the field | `inviteOperator` |
| `ApiKeysHelp` | How to call the partner's API with any key: its curl examples | — |
| `OwnBalances` | The member's balance in every program, with its partner and currency (API D67) | `listOwnAccounts` |
| `AddEmailForm` | *Add another email*: sends a verification link to it, says it was sent, and shows the API's errors on the field | `addOwnEmail` |
| `OwnMovements` | The member's movements, newest first, a page at a time: date, kind, signed points, program and partner, and the reason of a reversal | `listOwnMovements` |
| `NewApiKey` | The creation of a key on its own page, then its secret, shown once, with curl examples of the partner's API, until it is stored | `createApiKey` |
| `Webhooks` | The partner's webhook endpoint, the demo receiver by default, and what that receiver took; the secret shown once on rotation; the events, newest first, a page at a time, each with its attempts, a failed one with its redelivery, and an import's with a link to it | `getWebhookEndpoint`, `putWebhookEndpoint`, `rotateWebhookSecret`, `listWebhookEvents`, `getWebhookEvent`, `redeliverWebhookEvent`, `listDemoDeliveries` |
| `Imports` | The upload of a JSON Lines file of customers and operations, with an example to download and why a file was rejected; and the imports, newest first, a page at a time, with their progress | `uploadImport`, `listImports`, `listPrograms` |
| `ImportDetails` | An import's totals, refreshed until it ends; its rows, of a status or all, a page at a time, each with what it did; and the download of the failed ones | `getImport`, `listImportRows` |
| `SessionBar` | Who is signed in and *Sign out*, or a *Sign in* link | `getCurrentUser`, `signOut` |
| `SignInPage` | The link request form, or the sign-in of an opened link | `requestSignInLink`, `signIn` |

`PartnerSection` shows the members view, the overview, the form, and the
list, at `/partner`, and a member's details at `/partner/members/:id`. The
page of members comes from the URL, and a member's details go back to it.

Since step 5.4 the section shows only the signed-in user's partner: the API
scopes every endpoint to the partner of the user's session (API D45, D48), or
to the demo partner for an operator, who also has the Operator section, so the
client sends no partner. A partner enrols its customers with *Enrol a
customer*: a customer reference and an email link the customer to the member
with that email, or to a new one with a wallet (API D46). A taken email means
the partner already enrolled that customer.

Since step 5.5 a partner user also opens the partner's API keys at
`/partner/api-keys`, from the section's own navigation, which an operator does
not get, since the API answers `403` `partner_user_required` to a user of no
partner (API D47). A new key's secret stays on screen, with a copy button and a
warning, until the user says it is stored, in `OneTimeSecret`, the component
that shows a rotated webhook secret too. Since step 8.3 the mutation hands the
secret to the component's state and keeps the key without it, so neither the
query nor the mutation cache, nor the list, ever holds it.

Since step 8.12 a new key shows with `ApiKeyExamples`: curl commands for
every task of the partner's API, the key and the API's URL exported once, as
`LOYALTY_API_KEY` and `LOYALTY_API`, and the ids and the currency each task
needs as shell variables to set; a write that moves points sends a fresh
`Idempotency-Key`. Since step 8.13 the keys' page holds only the list, with
*Create key*, a link to `api-keys/new`, where `NewApiKey` takes the name and
then shows the key and its examples, grouped and with only the first group
open, until the user says it is stored, which goes back to the list. That
page's state, not a cache, holds the secret, so a reload loses it. Since
step 8.14 *How to call the API*, a link beside *Create key*, opens the same
examples at `api-keys/help`, in `ApiKeysHelp`, with the key to fill in.
Since step 10.3 they include the imports: one command writes an example file,
the one the *Imports* view offers, in the currency of `CURRENCY`, and uploads
it, and others list the imports and the failed rows of one.
Since step 8.16 the keys' page also links, in a new tab, to the partner API's
reference and its OpenAPI document, which the API serves at `/api/docs` and
`/api/openapi` (API D63).

Revoking asks for a confirmation in the key's row, and a revoked key stays
listed with its date, hidden until the user checks *Show revoked*. Since step
8.15 each revoked key then has a *Mark*, and *Delete marked for good* asks to
confirm before archiving the marked keys, one at a time, with
`POST /api/v1/api-keys/:id/archival` (API step 8.17): they leave the list for
good, a failure leaves the rest marked, and the list reloads either way. The
audit log shows each as *Deleted an API key*.

Since step 11.2 each key shows the addresses it is accepted from, its IPv4 or
IPv6 ranges in canonical form, or *Any address* when it has none (API step
11.3). `NewApiKey` takes them in an optional *Allowed addresses* field, and an
active key's *Edit* opens them in its row, where *Save addresses* replaces them
with `PATCH /api/v1/api-keys/:id` and an empty field accepts the key from any
address again. The ranges are typed one per line or separated by commas, as
the hint under each field shows with examples, and the API checks each: a
rejected range shows on its field, and a key revoked meanwhile says so. The
audit log shows the change as *Changed an API key's addresses*, with the key's
name and its ranges.

Since step 11.9 the audit log reads the entries that the API's use cases
record since its step 11.27: a system actor, which acts in a job or a task by
a fixed id, shows by its name, such as *seed (system)*, and *Renamed a member* shows
both names, the member, and the customer reference.

Since step 6.9 the Partner section at `/partner` opens to partner users only
(D24, API D60): the API answers an operator `400` `partner_required` without a
partner, so an operator gets *Section not available* there and no *Partner*
link in the navigation, and manages a partner only from the Operator section,
with *Manage as*. `PartnerSection` therefore always offers its navigation.

Since step 6.12 the same navigation opens *Users* at `/partner/users`, or under
the managed partner's path for an operator (API steps 7.14 and 7.24, API D59).
`PartnerUsers` lists the partner's users from `GET /api/v1/users` and invites
a colleague with `POST /api/v1/users`: the email is trimmed and required
before sending, a `422` on `/data/attributes/email`, such as a taken email,
shows on the field, and a success says the colleague will get an email to sign
in and reloads the list. Both pages are offered wherever the section shows: to
a partner user and to an operator managing a partner.

Since step 8.1 the same navigation opens *Webhooks* at `/partner/webhooks`,
for a partner user and an operator managing a partner (API D62):

- The endpoint's form, from `GET /api/v1/webhook-endpoint`, sets it with a
  `PUT`: *Use the demo receiver*, checked while the endpoint is the API's demo
  receiver, every partner's default (API step 8.5), or the partner's own URL,
  required before sending; and *Enabled*. Since step 8.22, while *Use the
  demo receiver* is checked, *Failure rate (%)* shows the endpoint's
  `demoFailureRate` and sends it, a whole number from 0 to 100 checked before
  sending, so the receiver fails that share of the deliveries at random and
  the retries can be tried by hand (API step 8.25). Leaving the demo receiver
  for an own URL also rotates the secret, since the demo receiver's was never
  shown, so the partner gets one to verify its deliveries.
- *Rotate secret*, after a confirmation, shows the new secret as a new API
  key's, in `OneTimeSecret`, until the user says it is stored; the mutation
  keeps the endpoint without it, so no cache holds it.
- While the endpoint is the demo receiver, *Received by the demo receiver*
  lists what it took, kept in the API's memory, from `GET
  /api/v1/demo-receiver/deliveries`, which only the partner's users and
  operators acting for it read (API step 8.8): when, which event, whether the
  signature was verified, and the answer; *Refresh* reads it again.
- *Events* lists the partner's events, newest first, a page at a time, with
  their status. *Show* opens one's attempts, each with its endpoint's status
  code or the error that left it without one; a failed event offers
  *Redeliver*, which refreshes the webhooks' queries, so the list shows its
  new status. Since step 10.3 the event of an import's end, `import.completed`
  (API step 10.6), links to the import's page, by its `importId`.

Since step 10.1 the same navigation opens *Imports* at `/partner/imports`, for
a partner user and an operator managing a partner (API D68):

- *Upload a file* sends a JSON Lines file of customers and operations to `POST
  /api/v1/imports` as it is, with the type `application/jsonl`. A file is
  required, of up to the API's `imports.maxBytes`, before sending, and the
  hint states that size and `imports.maxLines` once the settings load (D28).
  The API accepts it whole, to apply it in the background, or rejects it with
  a `413` or a `422`, whose detail, such as the number of the invalid line,
  shows under the form. The field is emptied either way, so a corrected file
  can be chosen again.
- *The file* explains what it holds, and downloads an example, which the client
  writes in the currency of the partner's first program.
- *Uploaded files* lists the imports, newest first, from `GET /api/v1/imports`,
  with their status and how many of their rows were applied, failed, or are
  pending. Its page lives in the URL as `?page=&size=`. An upload reloads the
  list at its first page, and *Refresh* reads the progress again. Each opens its
  own page.

Since step 10.2 an import has its own page, `/partner/imports/:id`, which
`ImportDetails` shows:

- Its totals, from `GET /api/v1/imports/:id`, read again every 2 seconds while
  it is `processing`, and never after.
- Its rows, from `GET /api/v1/imports/:id/rows`, a page at a time, read again
  whenever the totals change: the line, the customer, the operation, its points
  or the customer's name and email, the status, and the reason it failed or the
  transaction of an applied operation. *Status* chooses which: the failed ones
  at first when there are any, and otherwise all. The choice and the page live
  in the URL as `?status=&page=&size=`, replacing it, so going back leaves the
  import.
- *Download failed rows*, once the import is completed, reads them all, 100 at a
  time, and saves them as a JSON Lines file, each as the uploaded file had it
  with the `reason` it failed, which the API ignores, so it can be corrected and
  uploaded again.

Since step 5.7 the overview reads the partner's activity summary, `GET
/api/v1/activity` (API steps 7.11 and 7.16, API D50), in one request: the
number of members and the net points of each program. Its key is
`['members', 'activity']`, so an enrolment or a movement, which invalidate
`['members']`, refreshes it.

Since step 7.15 *Transactions* replaces the overview's latest transactions:
`listTransactions(page)` reads every transaction of the partner, newest
first, from `GET /api/v1/transactions` (API step 7.26). The client finds each
transaction's member through the included account and its wallet, as
`PartnerTransaction`'s `memberId`, and the list opens it. The activity's own
latest transactions are no longer read.

Since step 7.16 each row names its member as the partner enrolled them (API
step 7.27): the client reads the included `members` resources into
`PartnerTransaction`'s `member`, `{ id, customerReference, name }`, and
rejects a page whose member is not included. The customer reference is the
link to the member, named *View member* and the reference for screen readers,
and the name sits beside it in muted text, instead of a *View member* link on
every row.

Since step 7.17 the reference and the name sit in two cells, under one
*Member* header that spans both, so the names line up in their own column.
A transaction without a member leaves both cells empty.

## Visual design

Since step 7.1 the app has its own CSS on custom properties, without a
component library (D25). `main.tsx` loads `styles/tokens.css`, the design
tokens, and `styles/base.css`, the base styles that read them: typography,
spacing, radii, the colors of each palette, and a visible focus ring on
`:focus-visible`. `--transition` drops to `0s` under
`prefers-reduced-motion`.

The light palette applies by default and the dark one when the system prefers
it. `ThemeSelect`, a *Theme* select of *System*, *Light*, and *Dark*, lets the
user force either: `theme/theme.ts` sets `data-theme` on `<html>` and keeps
the choice in `localStorage` under `theme`, and *System* removes both. An
inline script in `index.html` applies a forced theme before the first paint,
so the page never flashes the other palette.

```mermaid
flowchart LR
  Stored[localStorage theme] -->|index.html script, ThemeSelect| Attr["html data-theme"]
  System[prefers-color-scheme] --> Tokens[tokens.css]
  Attr --> Tokens
  Tokens -->|custom properties| Base[base.css and Logo]
```

`Logo` draws the seal, its star, and the *LoyaltyEngine* wordmark in SVG on a
transparent background, with the tokens' colors, so it suits both palettes;
it is the page's `h1`, named *Loyalty Engine*. `public/logo.svg` is the same
logo with the light palette's colors fixed, for use outside the app, such as
the README. `tokens.test.ts` reads
`tokens.css` and checks that every text color meets WCAG AA, 4.5:1, on the
backgrounds it sits on, and the focus ring 3:1, in both palettes, and that the
system's dark palette matches the forced one.

Since step 7.2 `App` lays out the shell that `styles/layout.css` styles: a
`header`, the page's banner, over the page in `main`, both centered within
`96rem` since step 8.9. The header holds the logo as the `h1`, a link home; the
*Sections* navigation; and, at its end, the API's status, the *Theme* select,
and the session. Since step 8.17 a *Repo GitHub* link, with GitHub's mark,
small, comes before the API's status and opens the project's main
repository, the API's, in a new tab. The sections' navigation and each
section's pages, *Operator* and *Partner*, share the `tabs` style, which
marks the current page from the `aria-current="page"` that `NavLink` sets, and
*Acting for* stands out as a bordered strip. Below `40rem` the header stacks
its parts.

```mermaid
flowchart TD
  Shell[".app"] --> Header["header: banner"]
  Shell --> Main["main: the section's routes"]
  Header --> Brand["h1: Logo, a link home"]
  Header --> Nav["nav Sections: tabs"]
  Header --> Tools["API status, Theme, session"]
  Main --> PageNav["nav Operator or Partner: tabs"]
```

Since step 7.3 `styles/forms.css` styles the fields and buttons. Fields
have a border of `--color-field-border`, 3:1 against the backgrounds as
WCAG asks of a control's boundary, and turn to the danger color when
`aria-invalid` is set; the message under them, `field-error`, keeps the
`aria-describedby` that names it. Every button is secondary by default, a
form's submit button is primary, in the accent color, and `button--danger`
marks the actions that cannot be undone: revoking an API key and reversing
a transaction. Disabled controls fade and show a `not-allowed` cursor, and
a pending button keeps its *…ing* label. `tokens.test.ts` also checks the
fields' border and the text on the danger color.

Since step 7.4 `styles/tables.css` styles the lists. Every table sits in a
`TableScroll`, a `section` named after it, as *Members table*, that the
keyboard can focus and that scrolls sideways when the table is wider than
the screen; cells keep to one line, headers sit on the surface color, and
rows highlight on hover. The `pagination` nav lays out its buttons and page
text in a row, and each list's empty message, `empty-state`, shows as a
dashed, centered panel in muted text.

Since step 7.5 `styles/feedback.css` sets the page's messages apart: in
`main`, an alert is a band with a danger-colored edge and a status message
one with a success-colored edge, while *Acting for* keeps its own strip.
`Stats` shows a summary's figures as a list of cards named *Totals*, each a
label over its value: the members of the partner's overview and the
partners and members of the platform's summary.

Since step 7.6 a *Skip to content* link comes first on every page: hidden
until it takes the focus, it moves the keyboard past the header to `main`,
`#content`, which takes the focus without drawing a ring.

Since step 7.8 the lists are lighter to scan. `formatNumber`, in
`components/numbers.ts`, separates the thousands of every figure, as
*5,345,357*, in the tables, the balances, the points moved, the audit log's
details, and the cards. Figure columns take `num`, aligned to the right
with digits of one width. A button that opens a page, such as a partner's or
a member's name in a list, takes `link-button` and reads as a link, while
actions keep the button style. `Pagination` shows its buttons only when
there is more than one page.

Since step 7.9 the header shows the API's status as *API* and an indicator:
a hollow circle while checking, a filled green dot when the API is available,
and a red cross when it is not, so its shape tells the state apart without
color. The indicator is an image named with the full message, such as the
reason the API is unavailable, which a tooltip of its own shows at once on
hover.

Since step 7.10 `PageLayout` lays out the pages with widgets as a body and
a side column, which is absent from pages without widgets. Since step 8.9
the column comes first in the document and the grid puts it on the right;
under `64rem`, where the body has no room beside it, it stacks above the
body. The body holds the lists and the column the forms,
the cards, and the short tables. Since step 7.18 a page may have a lead, a
member's wallets, above the body, which under `64rem` stays first, above the
column:

| Page | Body | Side column |
| --- | --- | --- |
| *Platform* | *Programs* | The totals |
| *Partners* | The partners | *Onboard a partner* |
| The partner's *Members* | *Transactions*, the members | *Overview*, *Enrol a customer* |
| A member | The wallets, the transactions | The points form |
| The operator's *Members* | The members | *Filters*: the search by email |
| *Audit log* | The partner filter, above the entries | — |
| *API keys* | The keys, with *Create key*, *How to call the API*, and the API's reference | — |
| *Users* | The users | The invitation |
| *Imports* | The imports | The upload, and what the file holds |
| *Webhooks* | What the demo receiver took, the events | The endpoint's form and its secret |
| A partner, for the operator | *Transactions* | The *Members* card, a card per program |

`Dashboard` holds `Overview`, the figures, and `Transactions` lists the
partner's transactions beside them.
Forms in the column put their labels above full-width fields, and a single
page of members shows its page text once, above the list.

Since step 7.11 the lists' filters are *Filters* widgets in the side column.
`MemberFilters` holds the operator's filters of members, by email and, since
step 7.14, by partner.
`AuditFilters` chooses the audit log's partner among the first page of the
operator's partners, of the API's largest size, or *Every partner*, applied as
soon as it changes; a partner chosen from its details but past that page
stays chosen as *The chosen partner*. Since step 8.10 it sits above the
log's table, below its heading, instead of in a side column, since the
table needs the page's width. Both filters stay in the URL. Each
partner in the operator's list of members opens its details.

Since step 7.12 `Pagination`, which every paginated list shares, moves to the
first, previous, next, and last pages with *|<*, *<*, *>*, and *>|* buttons,
named *First page*, *Previous page*, *Next page*, and *Last page* for screen
readers and as tooltips, and disabled where they do not apply. The current
page's number sits in a *Page* field. Its arrows, and the arrow keys, go to the
page they step to at once: a step has no input type in Chrome and
`insertReplacementText` in Firefox, while typing gives another, so a number
being typed, such as the 1 of 12, asks for nothing. A number
typed goes on Enter, on leaving the field, or with the *Go* button, enabled only
for another page from 1 to the last; the page is asked for once, at the size of
the pages, and any other number restores the current one. The row reads *Page
[n] of N* and *Go*, between the buttons, and ends with the count, such as *102
members*. A single page still shows its text only.

Since step 7.13 a partner's details for the operator show each fact once.
`OperatorPartnerDetails` keeps its name, *Manage as*, and *Audit log*, and,
within its `PartnerScope`, the body holds its latest transactions, each
opening its member in the Operator section, while the side column holds
`Overview` untitled: the *Members* card and a card per program with its
points earned, redeemed, and outstanding. The programs' tables and the
members' line are gone, and the Partner section's *Overview* shows the same
program cards.

Since step 7.14 the operator's members filter by partner too (API step 7.25).
`MemberFilters` puts a *Partner* choice, shared with `AuditFilters` as
`PartnerSelect`, beside *Email*: the partner applies as soon as it changes
and *Search* applies the email, each keeping the other. Both live in the URL,
as `?partner=` and `?email=`, with the page; new filters start at the first
page. A `MemberFilter`, `{ email, partnerId }`, carries them to
`listAllMembers(page, filter)`, which sends `filter[email]` and
`filter[partner]`, and to the cache key. With a partner, an empty result says
*No members match these filters*. A partner's details no longer list its
members: its *Members* card, through `Overview`'s `onViewMembers` and a
`Stat`'s `action`, has a *View members* button that opens
`/operator/members?partner=<id>`. The Partner section's own *Overview* has no
such button.

Since step 7.15 a partner's details and the Partner section's *Overview* show
*Transactions*, a page at a time with `Pagination`, instead of the latest
ten. Its page lives in the URL as `?transactions-page=&transactions-size=`,
read by `pageFrom(params, prefix)`, so on the Partner section's *Overview* it
stays apart from the members' `?page=&size=`; `withPage` changes one list's
page and keeps every other parameter.

## Data flow

TanStack Query holds the data of the API (D15). A view asks for its data with
`useQuery`, a key from `queryKeys`, and a function of the API client, and
renders whether it is pending, failed, or loaded. The cache answers when it
already has the key, and refetches when the key is invalidated.

| Key | Data | Function |
| --- | --- | --- |
| `['health']` | Readiness of the API | `getHealth` |
| `['settings']` | The API's limits that the client follows, never stale | `getSettings` |
| `['partner', scope, 'members', 'page', page]` | A page of members | `listMembers` |
| `['partner', scope, 'members', 'one', id]` | A member | `getMember` |
| `['operator', 'partners', 'summary']` | The platform's summary, which an onboarding refreshes | `getPlatformSummary` |
| `['operator', 'partners', page]`, `['operator', 'partner', id]` | The operator's pages and details of partners; an onboarding invalidates every page under `['operator', 'partners']` | `listAllPartners`, `getAnyPartner` |
| `['operator', 'members', email, page]`, `['operator', 'member', id]` | The operator's pages and details of members | `listAllMembers`, `getAnyMember` |
| `['operator', 'auditEntries', partnerId, page]` | A page of the audit log, of every partner or of one | `listAuditEntries` |
| `['operator', 'operators']` | The operators, which an invitation or a revocation refreshes | `listOperators` |
| `['operator', 'reconciliation']` | The ledger's reconciliation, which *Run again* refetches | `getReconciliation` |
| `['partner', scope, 'members', 'activity']` | The partner's activity summary | `getActivity` |
| `['partner', scope, 'members', 'partnerTransactions', page]` | A page of the partner's transactions, which an enrolment or a movement refreshes | `listTransactions` |
| `['partner', scope, 'members', 'one', id, 'wallets', page]` | A page of a member's wallets | `listMemberWallets` |
| `['partner', scope, 'users']` | The partner's users | `listPartnerUsers` |
| `['partner', scope, 'apiKeys']` | The partner's API keys, without secrets | `listApiKeys` |
| `['partner', scope, 'webhooks', 'endpoint']` | The partner's webhook endpoint, without its secret | `getWebhookEndpoint` |
| `['partner', scope, 'webhooks', 'events', page]`, `['partner', scope, 'webhooks', 'event', id]` | A page of the webhook events, and one with its attempts, which a redelivery refreshes | `listWebhookEvents`, `getWebhookEvent` |
| `['partner', scope, 'webhooks', 'demoDeliveries']` | What the demo receiver took | `listDemoDeliveries` |
| `['partner', scope, 'imports', 'page', page]` | A page of the partner's imports, which an upload refreshes | `listImports` |
| `['partner', scope, 'imports', 'one', id]`, `['partner', scope, 'imports', 'rows', id, status, page]` | An import, read again until it ends, and a page of its rows, which its progress refreshes | `getImport`, `listImportRows` |
| `['partner', scope, 'programs']` | The partner's programs, in one page of the API's largest size | `listPrograms` |
| `['partner', scope, 'members', 'wallet', id, 'transactions', page]` | A page of a wallet's transactions | `listWalletTransactions` |

Since step 6.4 the keys of a partner's data start with `['partner', scope]`,
where `scope` is `own` for the signed-in user's partner or the id of the
partner an operator manages, so one partner's data is never shown for
another. The components read them with `usePartnerKeys`, from the
`PartnerScope` around the section. Below, `['members']` stands for
`['partner', scope, 'members']`.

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

Since step 11.5 `queries/settings.ts` reads the API's limits from
`GET /api/v1/settings` once and keeps them for the session (D28).
`useSettings` gives them to a view that shows or checks them, such as the
import form. A list read whole asks for the first page of
`pagination.maxSize`: with `largestPage` once the settings load, or with
`useWholeList`, which wraps a list function such as `listPrograms` so that it
reads the settings from the cache first.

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
redeems points in one of them, asking which only when there are several. It
accepts only positive whole amounts, offers the partner's programs by name and
currency, the first chosen, which `MemberDetails` loads first and replaces by
a message when there are none, disables itself while a request is pending, and
renews the key after a success or any change of the movement, so a retry after
a failure reuses it. A `422` shows next to its field by `source.pointer`, such
as `too_large` or `unknown_currency`, and `insufficient_balance` as a message
of the form. After a movement the Partner section invalidates every key under
`['members']`, so the balances refetch.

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

### Sign-in

The API signs people in with magic links and keeps the session in its
`HttpOnly` cookie on `api.`, on the same site as `app.` (API D42, D44; D19).

```mermaid
sequenceDiagram
  participant User
  participant App as SignInPage
  participant Cache as Query cache: session
  participant API
  User->>App: email on /sign-in
  App->>API: requestSignInLink, POST /sign-in-links
  API-->>App: 202, the same for any email
  User->>App: opens or pastes /sign-in#token=…
  App->>App: reads each new token and removes it from the address
  App->>API: signIn, POST /sessions, with credentials
  API-->>App: 201 user and csrfToken, Set-Cookie le_session
  App->>Cache: drops every other query, stores the session
  App->>User: /partner
  User->>App: Sign out
  App->>API: signOut, DELETE /sessions/current, X-CSRF-Token
  App->>Cache: drops every other query, session null
```

- Every request sends `credentials: 'include'`, so the cookie goes along;
  JavaScript never reads it.
- `useSession` reads `GET /api/v1/me` once into `queryKeys.session`: the
  session, `null` on a `401`, or an error, which the bar shows as neither
  signed in nor out. Signing in and out set that entry, without another read,
  with `replaceSession`, which first cancels a `/me` still in flight, so its
  late answer cannot undo a sign-in (step 8.5), and drops every other query:
  each user reaches only their partner's data (API D45), so none of it
  outlives the session (D21).
- A `401` of any other read or write of a signed-in user means the session
  expired: the query client's caches call `replaceSession` with `null`, and
  the section's guard sends the user to `/sign-in` (D21). An invalid or
  expired sign-in link's `401`, `invalid_sign_in_link`, keeps the session
  and only shows its error, since step 8.5.
- The CSRF token comes in the session and goes in `X-CSRF-Token` on every
  write: the API client remembers the token of the last session it read, from
  `/me` or signing in, sends it on every request that is not a `GET`, since
  the API checks it on cookie writes (API D45), and forgets it when signing
  out. It lives only in memory, and a reload reads it again from `/me`.
- The page reads the token from the fragment and replaces the address
  without it, so it stays in neither the history nor a bookmark. Since step
  11.1 `useLinkToken` reads it whenever the fragment changes, not only when
  the page mounts: a link pasted into the address bar of the open page, such
  as an operator's demo link after signing out, changes only the fragment,
  and the browser does not reload. A ref keeps the token last sent, so each
  token is sent once, even when StrictMode runs the effect twice, since a
  link works once. `VerifyEmailPage` uses the same hook.
- An expired or used link shows its message above the request form; too many
  requests show a `429` message.

## Errors

| Error | When | Shown as |
| --- | --- | --- |
| `ApiError` | The API answers with an error document | Its status, or field messages for validation |
| `NetworkError` | No response: the API is down or CORS blocks the origin | "the API could not be reached" |
| `ResponseFormatError` | A response of an unexpected shape | "unexpected response" with its status |

## Configuration

`VITE_API_BASE_URL` comes from `.env.development` or `.env.production`, both
committed, and Vite embeds it at build time. `config.ts` fails on load when it
is missing or not an http(s) URL (D3). Since step 11.4 `VITE_REPO_URL` sets
the repository that `RepoLink` shows, the project's when unset, and fails on
load when it is not an `https` URL (D27). The messages after sending a
sign-in or verification link say that it works for a limited time, without a
number, since the API configures it. Since step 11.5 the limits that the API
configures and publishes in `GET /api/v1/settings` are read from it at run
time, not built in (D28).

## Tests

Vitest runs in jsdom with React Testing Library. Tests sit next to their code.
Component tests use fake API functions, rendered with `renderWithQueries`, a
fresh client of the app, from `createQueryClient`, that never retries, and the
client's tests a fake `fetch` (D7, D15), so `npm test` needs neither the API nor
configuration.

`src/ledger.test.tsx` runs the app with the real API client over a fake
`fetch`: an in-memory API that applies the API's idempotency rule. It covers
the ledger views end to end, including an earn that the API applies but whose
answer is lost, retried with the same `Idempotency-Key` and applied once.
Its first render mounts the whole app, which takes some 15 ms alone but up to
half a second while other suites load the machine, near Testing Library's
default wait of 1 second, which it once exceeded. Since step 11.6 only the two
waits of that first render allow 5 seconds; the fake API answers at once, so
the longer wait hides no slow request, and every later wait keeps the
default.

Since step 7.6 `App.test.tsx` runs axe, through `test/axe.ts`, on the main
views of each section and on the sign-in page, once each has loaded, and
expects no violation (D26). jsdom computes no styles, so axe's contrast rule
stays off there and `tokens.test.ts` checks the contrast instead.

Since step 9.2 the Wallet section is tested the same way: `OwnBalances` and
`OwnMovements` over fake API functions, with their pages and their empty and
error states; the client's parsers of `memberAccounts` and `memberMovements`
over a fake `fetch`, which also checks that the requests go to `/me` and name
no member; and in `App.test.tsx`, that only a member opens the section, that
it loads nothing for any other user, and that `/wallet` passes the axe
checks. Since step 9.3 `AddEmailForm.test.tsx` and `VerifyEmail.test.tsx`
cover adding and verifying another email, and `/verify-email` passes the axe
checks too.

| Case | Points form | Reversal |
| --- | --- | --- |
| Success | `ledger.test.tsx`, `TransactionForm.test.tsx` | `TransactionHistory.test.tsx`, `App.test.tsx` |
| Validation | Amount and `422` fields | Required reason |
| Insufficient balance | `ledger.test.tsx`, `TransactionForm.test.tsx` | `TransactionHistory.test.tsx` |
| Network failure | `ledger.test.tsx`, `TransactionForm.test.tsx` | `TransactionHistory.test.tsx` |
| Retry with the same key | `ledger.test.tsx`, over HTTP | `TransactionHistory.test.tsx` |
| Refresh only when confirmed | `App.test.tsx` | `App.test.tsx` |

`src/session/SignIn.test.tsx` covers the sign-in flow inside StrictMode, as
the app runs: the link request and its errors, a link opened once and removed
from the address, a link pasted into the address of the open page, sent once
since step 11.1, as `VerifyEmail.test.tsx` checks for its page too, an
expired or used link, and the session kept and ended
with its CSRF token, dropping the previous user's data when signing in or
out. The client's tests check credentials, the CSRF header, and the empty
`204`. `App.test.tsx` covers the role-based navigation, the partner's own
navigation, which offers API keys to a partner user and not to an operator,
and a session that expires during a read or a write, which goes to sign-in.
The partner scope is the API's (API D45): the client sends no partner, as the
client's tests of each URL show.

The Operator section's tests (step 6.2) cover its guard in `App.test.tsx`: an
operator lands on it, a visitor without a session goes to sign-in, a partner
user or a user without roles gets *Section not available* without a request,
and an expired session goes to sign-in. They also cover its routes, the page
of a list read from the URL and going back from details opened by their URL.
`OperatorViews.test.tsx` covers each view loaded, empty, not found, and
failing, and the client's tests parse each document and reject an
unknown partner or a program that is not included.

Since step 6.3 an operator onboards a partner from `OnboardingForm`, above the
partners list, with `onboardPartner` (API D51): the partner's name and the
first program's currency are required, and the program's name and the first
user's email optional; the client leaves out an empty optional value. The form
checks the API's rules first, shows a `422` on its field by `source.pointer`,
`taken` included, and, once the API confirms, invalidates the pages of
partners and opens the new partner's details. `OnboardingForm.test.tsx`
covers it, and `App.test.tsx` the landing on the details.

Since step 6.4 an operator manages any partner as its staff would (API step
7.17, API D52): *Manage as* in a partner's details opens the Partner section
at `/operator/partners/:id/manage`, so the partner lives in the URL and
survives a reload, a link, and going back. The section there uses
`api.forPartner(id)`, a client that sends `X-Partner-Id` with every request
and shares the session's CSRF token, inside a `PartnerScope` for its cache
keys, and manages the partner's API keys too. A notice, *Acting for* and the
partner's name, stays above every page of the section, with *Change partner*
back to the partners list. Since step 8.4 the section is keyed by the
partner, so going straight to another one, through the history or a link,
starts its views afresh, without the previous partner's form values or
shown secret. At `/partner` an operator still acts for the demo partner.
`App.test.tsx` covers managing two partners in turn, each with its own data,
and going back to a partner without keeping another's unsaved values, and
the client's tests the header.

Since step 6.5 the partners page opens with `PlatformSummary`, from `GET
/api/v1/operator/summary` (API step 7.18, API D53): the number of partners
and members and each program's net points with its partner. A partner's
details show its activity with the Partner section's `Dashboard`, read with
`api.forPartner(id)` inside its `PartnerScope`, so it shares the cache of
managing that partner; a latest transaction opens its member in the Operator
section. `OperatorViews.test.tsx` covers the summary, and `App.test.tsx` the
two pages.

Since step 7.7 the summary has its own *Platform* tab, the Operator section's
home page at `/operator`: the totals as cards, then *Programs*, whose rows
each open their partner's details. The *Partners* tab, at
`/operator/partners`, keeps the onboarding form and the list of partners,
which *Change partner* and a partner's *Back to partners* lead to.

Since step 6.6 the operator's members have a search by email above the list
(API step 7.19, API D54). The text lives in the URL as `?email=`, with the
page, so a search survives a reload, a link, and going back; a new search
starts at the first page, an empty one shows every member again, and the
box follows the URL. `listAllMembers(page, { email })` sends it as
`filter[email]`, the cache key includes it, and no match says *No member's
email contains* the text. `OperatorViews.test.tsx` covers the form and the
empty result, and `App.test.tsx` the URL.

Since step 6.7 the Operator section's navigation opens *Reconciliation* at
`/operator/reconciliation`, from `GET /api/v1/operator/reconciliation` (API
step 7.20, API D55). The component `Reconciliation` runs it when the page
opens and again with *Run again*, which refetches its query. A consistent
ledger shows a status that says so; otherwise an alert counts the
discrepancies and a table lists each one's kind, subject (a transaction or
an account, by public id, or *unknown*), currency, and expected and actual
amounts. The client rejects a kind or subject type it does not know with a
`ResponseFormatError`. `Reconciliation.test.tsx` covers the component,
`client.test.ts` the document, and `App.test.tsx` the navigation.

Since step 6.8 the Operator section's navigation opens *Audit log* at
`/operator/audit`, from `GET /api/v1/operator/audit-entries` (API step 7.21,
API D57). `AuditLog` lists who did what, newest first and a page at a time:
when, in the browser's locale; who, the user's email or the API key's name
marked *(API key)*; the partner, whose button opens its details, or a dash for
a user of no partner; the action; and its subject. A partner's details offer
*Audit log*, which opens the log at `?partner=` with that partner's id; the
filter lives in the URL with the page, the client sends it as
`filter[partner]`, and *Every partner* removes it. The client rejects an action,
actor, or subject type it does not know with a `ResponseFormatError`.
`AuditLog.test.tsx` covers the component, `client.test.ts` the document,
`OperatorViews.test.tsx` the partner's button, and `App.test.tsx` the
navigation and the URL.

Since step 8.18 the Operator section's navigation opens *Operators* at
`/operator/operators`, from `GET /api/v1/operator/operators` (API step 8.20,
API D64). `Operators` lists each operator's email, status, *Invited* until
they first sign in and then *Active*, last sign-in, *Never* before the first,
and when they were added. Any other operator has *Revoke*, which asks to
confirm in the row; the signed-in operator, from the session, is marked
*You* instead, and the API's `409` `operator_self_revocation` reads *you
cannot revoke yourself*. *Invite operator* opens `operators/new`, where
`NewOperator` sends the email, shows the API's `422` beside the field, says
the operator will get an email, and refreshes the list. The audit log labels
`operator_invited` and `operator_revoked` as *Invited an operator* and
*Revoked an operator*, with the operator's email as their details.

Since step 8.19 an operator's permanent demo link (API step 8.21, API D65)
signs in on the sign-in page as an emailed link does, since it carries its
token in the fragment, and the audit log labels each such sign-in,
`signed_in_with_demo_link`, as *Signed in with a demo link*, with the
operator's email as its details.
`Operators.test.tsx` covers both components, `client.test.ts` the documents,
and `App.test.tsx` the navigation and the session's operator.

Since step 6.10 each entry also shows its *Details* (API step 7.23, API
D58): a movement's signed amount, currency, and program, its member, and the
transaction a reversal reverses; an enrolment's member and customer
reference; a key's or token's name; an onboarding's partner and program. A
member's email is a button that opens their details at
`/operator/members/:id`, and an entry recorded before the API kept details
shows a dash. The client checks each field it reads when present.

Since step 6.11 the log also shows a colleague's invitation (API step 7.14,
API D59): the action *Invited a user*, its subject *User* with the invited
user's id, and their email as its details, without a link, since an invited
user is not a member.

Since step 8.8 the log also shows the webhooks' actions (API step 8.3, API
D62), which it failed to load before: *Set the webhook endpoint*, with the
endpoint's URL and *disabled* when it was left off, and *Rotated the webhook
secret*, with the URL, both on a *Webhook endpoint*; and *Redelivered a
webhook event*, on a *Webhook event*, with the event's id. Each change is its
own entry, since the API records it each time.

Since step 8.11 the log's *Subject* and *Details* wrap, breaking a long id
or URL anywhere, and *Details* keeps between `14rem` and `24rem`, so the
table fits the page's width without scrolling.

Since step 8.2 the webhook views are covered over fake API functions.
`Webhooks.test.tsx` covers the demo receiver as the default endpoint and what
it took; an own URL, required before sending, which rotates the secret and
shows it once until *I have stored it*; the demo receiver's failure rate,
shown only for it, checked from 0 to 100 and sent; disabling the endpoint and rotating
the secret after a confirmation; an event's attempts, with their status code
or error; and the redelivery of a failed event, with its new status, or its
error, leaving the event failed. Since step 10.3 it also covers the link of an
import's event to its page. `App.test.tsx` covers an operator managing
the webhooks of the partner it acts for, through `api.forPartner(id)`, and a
rotated secret gone after leaving the view and coming back, since the cache
never holds it; its axe checks include the *Webhooks* view. The client's
tests check each webhook request and parse each document.

Since step 10.1 `Imports.test.tsx` covers the list, its page, and *Refresh*; an
upload, which shows its import; a file missing or too large, which is not sent;
the API's rejection and any other failure; and the example. `App.test.tsx`
covers the page in the URL and an operator importing for a partner, and its axe
checks include the *Imports* view.

Since step 10.2 `ImportDetails.test.tsx` covers the totals; the rows it opens
on, their filter, and their page; the refresh until the import ends, with fake
timers; the download of every failed row; and the errors. `App.test.tsx` covers
the rows in the URL and going back, and its axe checks include the page.

## Code quality

Biome lints and formats the code, configured in `biome.json` to match its
style: two spaces, single quotes, no semicolons, and 110 columns (D13).
Markdown is left to markdownlint. `npm run quality` runs Biome, the type
check, and the tests.

## Continuous integration and deployment

The `Quality` workflow of GitHub Actions has two jobs (D14):

- `quality`, on every push to `main` and every pull request, installs the
  dependencies with `npm ci` on the Node.js of `.node-version`, then runs
  `npm audit --audit-level=high`, `npm run quality`, markdownlint on the
  documentation, and the build.
- `deploy`, only on a push to `main` and only after `quality` passes, builds
  the site and deploys it with `npx wrangler deploy` as an assets-only Worker,
  behind Cloudflare Access. One deployment runs at a time.

The build also writes `dist/_headers`, which the Worker sends with every
response: a Content Security Policy that runs only the site's scripts and its
inline theme script, by its hash, and reaches only the site and the API,
`frame-ancestors 'none'`, HSTS, `nosniff`, and a referrer policy. A Vite
plugin, `build/securityHeaders.ts`, generates it from the built `index.html`
and `VITE_API_BASE_URL` (step 11.7, D30).

A second workflow, `Checks comment` (`.github/workflows/checks-comment.yml`
with `.github/scripts/checks-comment.sh`), keeps the outcome and link of each
of those jobs in one comment of the issue that the pull request closes, before
and after the merge (step 11.8, D16).

```mermaid
flowchart LR
  Push[push or pull request] --> Quality[quality: npm ci, npm run quality, markdownlint, build]
  Quality -->|push to main| Deploy[deploy: build, wrangler deploy]
  Deploy --> Worker[Cloudflare Worker]
```

A ruleset lets changes reach `main` only through squashed pull requests that
pass `quality` (D16), so every push to `main` is a merge that passed CI.

[The deployment guide](DEPLOYMENT.md) records the settings.
