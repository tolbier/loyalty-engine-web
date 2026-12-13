# Development

How to configure, run, test, and deploy the web client. The
[API's local setup](https://github.com/tolbier/loyalty-engine-api/blob/main/docs/SETUP_LOCAL.md)
starts the API and this client together from scratch.

## Prerequisites

- Node.js 24.21.0 (see `.node-version`) and npm 11. With
  [asdf](https://asdf-vm.com/), enable `legacy_version_file = yes` in
  `~/.asdfrc` so it reads `.node-version`.
- A running Loyalty Engine API; see [Start the API](#start-the-api).

## Configuration

| Variable | Purpose | Value |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL of the API, without `/api` | See below |
| `VITE_REPO_URL` | Repository linked from every page's header, an `https` URL | `https://github.com/tolbier/loyalty-engine-api` when unset |

Vite loads it from files in the repository, so no setup is needed:

| File | Used by | Value |
| --- | --- | --- |
| `.env.development` | `npm run dev` | `http://localhost:4000`, the local API |
| `.env.production` | `npm run build`, including the deploy job | `https://api.loyalty-engine.tolbier.com` |

Both are public URLs, not secrets. To point at another API on your machine,
set the variable in an ignored `.env.local`, or in the environment, which
takes precedence. Vite embeds the value at build time. If the value is missing
or is not an http(s) URL, the page fails on load with an error that says so.
A fork sets `VITE_REPO_URL` the same way to link its own repository; a value
that is not an `https` URL fails on load too.
[The configuration](CONFIGURATION.md) lists the constants that stay in the
code.

## Start the API

In the API repository, allow this app's origin through CORS and start the
server:

```bash
export CORS_ALLOWED_ORIGINS=http://localhost:5173   # or in its .envrc
docker compose up -d --wait
mix setup          # first time only
mix phx.server
```

The API listens on port 4000. Its
[development guide](https://github.com/tolbier/loyalty-engine-api/blob/main/docs/DEVELOPMENT.md)
has the rest of its configuration.

## Run the app

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The header shows *API* with a green dot when the
API is reachable, and a red cross when it is stopped or CORS blocks this
origin; hovering over it gives the reason.

To sign in, create a user in the API with `mix loyalty_engine.create_user
you@example.com --operator`, request a link at <http://localhost:5173/sign-in>,
and open the email in the API's local mailbox at
<http://localhost:4000/dev/mailbox>: its link comes back to this app's sign-in
page. Every section requires signing in, and shows only to the roles it allows:
the Operator section to operators, with every partner and every member of the
platform, members filtered by email and by partner, with the platform's totals
of partners, members, and points per program and each partner's activity,
where an operator also onboards a partner with its first program and user,
who gets an invitation by email, reconciles the ledger to see whether it is consistent,
and reads the audit log of who did what, for which partner, when, and with
which details, and the
Partner section to partner users. The Partner section shows only
the user's partner: its members, the customers it enrols, and its programs, in
which points move. A partner user also manages the partner's API keys, which
its systems send to the API, at *Partner › API keys*, and lists the partner's
users and invites a colleague by email at *Partner › Users*. At *Partner ›
Webhooks* it sets the endpoint that receives the partner's events, the demo
receiver by default, whose deliveries it lists, rotates the endpoint's secret,
and sees each event's attempts and redelivers a failed one. At *Partner ›
Imports* it uploads a JSON Lines file of customers and operations, with an
example to download, and sees what each of its rows did or why it failed. An
operator
works for any partner with *Manage as* in its details, under a notice of whom
they act for. To work as a partner user, create a partner and a user of it
from the Operator section, or with `mix loyalty_engine.create_partner Acme
--currency ACME --user you+acme@example.com`.

## Deployment

Each push to `main` that passes the checks deploys the site, from GitHub
Actions, to Cloudflare as an assets-only Worker:
<https://loyalty-engine-web.ltoyos.workers.dev>. The demo is private for now:
Cloudflare Access asks members of the Cloudflare account to sign in. It uses
the API deployed on Fly.io. [The deployment](DEPLOYMENT.md) records
the plan, the settings, and the decisions.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server on port 5173 |
| `npm test` | Runs the tests once |
| `npm run test:watch` | Runs the tests on every change |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm run preview` | Serves the build locally |
| `npm run lint` | Checks lint, formatting, and import order with Biome |
| `npm run format` | Formats the code and applies Biome's safe fixes |
| `npm run typecheck` | Type-checks without building |
| `npm run quality` | Runs lint, type check, and tests; run it before pushing |

GitHub Actions runs the same checks on every push to `main` and every pull
request (`.github/workflows/quality.yml`): `npm audit --audit-level=high`,
which fails on a high or critical advisory, `npm run quality`, markdownlint on
the documentation, and the build. Changes reach `main` only through pull
requests that pass them, and each merge deploys the site (D16). When a pull
request's description closes an issue, such as with `Closes #12`, the
`Checks comment` workflow keeps one comment in that issue with each job of
its runs and, after the merge, of the runs on `main`, the deploy included.
To preview a comment locally, with the GitHub CLI signed in, run
`REPO=tolbier/loyalty-engine-web SHA=<commit> DRY_RUN=1
.github/scripts/checks-comment.sh`.

VS Code recommends the Biome extension (`.vscode/extensions.json`), which
shows its diagnostics while you type. To format and organize imports on save,
set `biomejs.biome` as the default formatter in your own settings.

The tests check the main views with axe for accessibility, and use a fake
API client, so they need neither the API nor the
configuration.

## Test names

Every test name starts with the roadmap step that last changed what it
checks, as `[FE_X_Y]`, the key of the step's tickets and commits, followed by
the case: `[FE_4_7] [success] earns and redeems, …`. A new test takes the
current step, and so does a test whose checked behavior a later step changes,
with its title adjusted to its body. A mechanical change, such as a new
argument, a renamed helper, or formatting, keeps the test's step. Within a
`describe` block, consecutive tests are ordered by step, keeping the order of
the tests of one step; moving a test never takes it out of its block (D29).

## Structure

```text
src/
  config.ts       reads and validates VITE_API_BASE_URL and VITE_REPO_URL
  api/            the only code that knows the API's URLs and JSON:API
  components/     the views: API status, members, details, forms
  queries/        TanStack Query's client, the cache keys, and the intent key
  App.tsx         the layout and the routes of each section
  styles/         the design tokens of the light and dark palettes, the base styles, the layout, the forms, the tables, and the messages and cards
  theme/          the theme the user chooses: the system's, light, or dark
  sections/       one per role, with its routes, and the roles that open each
  session/        the session of the API's cookie and the sign-in page
build/
  securityHeaders.ts  the Vite plugin that writes dist/_headers (D30)
```

Tests sit next to the code they test, as `*.test.ts` and `*.test.tsx`.
