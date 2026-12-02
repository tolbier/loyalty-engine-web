# Deployment

The web client is a static site, deployed to Cloudflare Pages against the API
deployed on Fly.io (`https://loyalty-engine-api.fly.dev`). This document
records the deployment as roadmap section 2 builds it; steps not yet done are
marked as planned.

## Hosting plan

Checked on 2026-12-02 in the Cloudflare documentation:
[Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
(updated 2026-11-28) and
[Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/).

| Limit | Free plan | What this project needs |
| --- | --- | --- |
| Builds per month | 500 | One per push to `main`, plus previews |
| Concurrent builds | 1 per account | One at a time is enough |
| Build timeout | 20 minutes | The build takes seconds |
| Files per site | 20,000 | A handful |
| Size per file | 25 MiB | About 220 kB of JavaScript |
| Static asset requests | Free and unlimited | All requests are static |
| Projects per account | 100 | One |
| Deployments kept | The 100 most recent and production; others for 30 days | Enough history |

Decision: the free plan fits. The site has no Pages Functions, so the Workers
request quota does not apply. The documentation read does not say whether
preview builds count toward the 500 monthly builds; at this project's pace
either way fits.

## Node.js version

The Pages v3 build image reads the Node.js version from `NODE_VERSION`,
`.nvmrc`, or `.node-version`, but not from `.tool-versions`, and its default is
Node.js 22. Step 2.2 must therefore set Node.js 24.21.0 explicitly, without
keeping two sources of the version out of sync.

## Planned

- The Pages project, its build settings, and how a push deploys (step 2.2).
- The production `VITE_API_BASE_URL` and the previews' choice (step 2.3).
- The origin allowed by the API's CORS (step 2.4).
- The public-demo decision (step 2.5).
