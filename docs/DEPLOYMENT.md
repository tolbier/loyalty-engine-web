# Deployment

The web client is a static site, deployed as an assets-only Cloudflare Worker
against the API deployed on Fly.io (`https://loyalty-engine-api.fly.dev`).
Since step 3.4, GitHub Actions checks and deploys it (D14); section 2 deployed
it with Workers Builds, as the sections below record.

## Why Workers and not Pages

The roadmap first planned Cloudflare Pages. On 2026-12-02 the dashboard's
"Create application" flow offered only Workers for a Git repository; Pages
remained reachable only through a direct link, and Cloudflare documents a
migration from Pages to Workers. A static site works the same on both, so the
project uses Workers static assets rather than start on a product being phased
out of the dashboard. The cost is one configuration file, `wrangler.jsonc`.

## Hosting plan

Checked on 2026-12-02 in the Cloudflare documentation:
[static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
(updated 2026-11-12),
[Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
(updated 2026-11-25), and
[Workers Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)
(updated 2026-10-28).

| Limit | Free plan | What this project needs |
| --- | --- | --- |
| Static asset requests | Free and unlimited | All requests are static |
| Worker script requests | 100,000 a day | None: there is no Worker script |
| Build minutes | 3,000 a month | Well under a minute per build |
| Concurrent builds | 1 | One at a time is enough |
| Build timeout | 20 minutes | The build takes seconds |
| Files per Worker version | 20,000 | A handful |
| Size per file | 25 MiB | About 220 kB of JavaScript |
| Build variables | 64, of 5 KB each | Two |

Decision: the free plan fits. The Worker has no script, so requests are only
for static assets; the documentation says those are free and unlimited, but
does not say explicitly whether they count toward the daily 100,000 requests.

## Configuration in the repository

`wrangler.jsonc` declares an assets-only Worker named `loyalty-engine-web`
that serves `dist`, with `not_found_handling: "single-page-application"` so
unknown paths return `index.html`. Its `name` must match the Worker's name in
the dashboard, or the build fails. `wrangler` is a pinned development
dependency, so the build's `npx wrangler deploy` uses the same version as
local runs. `npx wrangler deploy --dry-run` checks the configuration locally.
`workers_dev` and `preview_urls` are set explicitly, so the production
workers.dev URL and the preview URLs do not depend on Wrangler's defaults.

## Node.js and npm versions

The Workers Builds image takes npm from `packageManager` in `package.json`, and
Node.js from the `NODE_VERSION` build variable, `.nvmrc`, or `.node-version`.
It does not take Node.js from `.tool-versions`: without the other sources, the
build log showed "Found a .tool-versions file in repository root" and then
"Detected the following tools from environment: npm@11.19.0, nodejs@24.22.1",
the image's default.

So the repository pins Node.js only in `.node-version`, read by both Workers
Builds and asdf. asdf reads it when `legacy_version_file = yes` is set in
`~/.asdfrc`; [the development guide](DEVELOPMENT.md) says so. There is no
`.tool-versions`, and no `NODE_VERSION` build variable, so the version lives
in one place.

## Deployment from GitHub Actions

Since step 3.4 the `deploy` job of `.github/workflows/quality.yml` deploys
each push to `main` that passes the `quality` job: it builds the site and runs
`npx wrangler deploy`. The Actions tab of the repository shows each run.

| Repository secret | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | A Cloudflare API token from the "Edit Cloudflare Workers" template, limited to this account |
| `CLOUDFLARE_ACCOUNT_ID` | The account id, shown in the dashboard's account home |

To set them without showing their values, run `gh secret set
CLOUDFLARE_API_TOKEN` and `gh secret set CLOUDFLARE_ACCOUNT_ID` in this
repository and paste each value when asked.

Workers Builds is disconnected from the repository in the Worker's Settings,
under Build, so it no longer builds on push. The table below records how it
was configured in section 2.

## The Worker

| Setting | Value |
| --- | --- |
| Worker | `loyalty-engine-web`, connected to `tolbier/loyalty-engine-web` |
| Production branch | `main` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview`, for branches other than `main` |
| Build variables | None: the API base URL comes from `.env.production` |
| Production URLs | <https://app.loyalty-engine.tolbier.com>, and <https://loyalty-engine-web.ltoyos.workers.dev> |

Until step 3.4 each push to `main` built and deployed production this way; the
Worker's Deployments tab still lists every deployment, including those from
GitHub Actions.

## Repository link

The deployed app links the project's repository, the default of
`VITE_REPO_URL`. A fork sets it in `.env.production`, or in the environment
of its build, to link its own.

## API base URL

`.env.production` sets `VITE_API_BASE_URL=https://api.loyalty-engine.tolbier.com`,
the API at `api.` of the project's domain since step 5.1, on the same site as
the app so the session cookie of sign-in can reach it.
`vite build` loads it, so every build embeds the deployed API's base URL
without a build variable in the dashboard. The value is not a secret: it
ends up in the public JavaScript. `npm run dev` reads `.env.development`, the
local API, instead; a local `npm run build` uses `.env.production` too.

Preview builds use the same file, because Workers Builds variables do not
differ between production and previews. Their origins
(`<preview>-loyalty-engine-web.ltoyos.workers.dev`) are not allowed by the
API's CORS, so previews show "API unreachable": they serve to review the
interface of a branch, not to use data.

## Private demo

Decided on 2026-12-02 (step 2.5): the demo stays private for now. The data in
the demo database is fictitious, but a public site would let anyone read every
member's email and create members, and the API has no rate limiting.

Cloudflare Access, on the free Zero Trust plan, guards the Worker:

| Setting | Value |
| --- | --- |
| Scope | All traffic: production and preview URLs |
| Policy | Cloudflare account: only members of this Cloudflare account |
| Login | `empty-hill-49eb.cloudflareaccess.com` |

Since step 5.1 the Worker also serves the custom domain
`app.loyalty-engine.tolbier.com`, declared in `wrangler.jsonc`: `wrangler
deploy` creates its DNS record in the `tolbier.com` zone and its certificate,
issued by Google Trust Services for that exact name, so a second-level name
needs no paid certificate.
The Access application of the Worker covers only the `workers.dev` URLs, so
the custom domain has its own self-hosted Access application, created in
Zero Trust under Access controls > Applications before the domain went live,
with the same policy: only members of this Cloudflare account.

A request without an Access session gets a 302 to that login, for the page,
its assets, and any other path. To let someone in, invite them to the
Cloudflare account, or add a policy for their email in Zero Trust under
Access controls > Policies.

Access guards only the web client. The API on Fly.io stays reachable by any
HTTP client, as it was before the site existed: CORS limits browsers, not
`curl`. So Access hides the interface; it does not protect the data. The
API's section 7 adds sign-in and authorization, and making the demo public is
roadmap step 14.1 (D10).

## Security headers

Since step 11.7 every response of the site carries a Content Security
Policy, `X-Frame-Options: DENY`, HSTS, `X-Content-Type-Options: nosniff`, and
`Referrer-Policy: strict-origin-when-cross-origin` (D30). The build writes
them to `dist/_headers`, which Workers assets applies to every path, the
single-page fallback included. The policy allows requests to the origin of
`VITE_API_BASE_URL` and the inline theme script by its hash, so both stay
right after a change to either. To check them locally, build and serve the
site as Cloudflare does:

```bash
npm run build
npx wrangler dev
curl -sI http://localhost:8787/members | grep -i -e content-security -e frame
```

## CORS

The API allows exactly the production origin,
`https://loyalty-engine-web.ltoyos.workers.dev`, through
`CORS_ALLOWED_ORIGINS` in the `[env]` section of its `fly.toml` (API
ticket #48). Local and preview origins are not allowed. A preflight from the
production origin answers with `access-control-allow-origin` for it, methods
`GET,POST`, and headers `accept,content-type`; one from another origin answers
with no CORS headers. A new client origin, such as a custom domain, needs a
change there and a `fly deploy` of the API.
