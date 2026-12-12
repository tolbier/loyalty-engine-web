# Loyalty Engine Web

![Loyalty Engine](public/logo.svg)

The browser client of Loyalty Engine, a small multi-partner loyalty-points
platform. Partners and operators sign in to it to manage members, points, and
the platform. It is a React and TypeScript single-page app that talks to
[the API](https://github.com/tolbier/loyalty-engine-api) over HTTP with
JSON:API, and shows only what the API confirms.

[The API's README](https://github.com/tolbier/loyalty-engine-api#readme)
describes the whole project, its domain and features, and its documentation.

## Main features

- **Sign-in**: passwordless magic links, with sections that show only to the
  roles they allow, and an API status indicator in the header.
- **Partner section**: the partner's members and their wallets and balances,
  enrolling customers, earning, redeeming, and reversing points in its programs,
  importing files of customers and operations, its API keys, its users and
  invitations, and its webhook endpoint with each event's deliveries and
  redelivery.
- **Operator section**: every partner and member of the platform with filters,
  the platform's totals and each partner's activity, partner onboarding,
  operator management, ledger reconciliation, and the audit log. An operator
  can also act for any partner with *Manage as*.
- **Accessible and themed**: light, dark, or the system's theme, with the main
  views checked with axe.

## Links

| What | Where |
| --- | --- |
| The web app | <https://app.loyalty-engine.tolbier.com> |
| The API and its references | [The API's links](https://github.com/tolbier/loyalty-engine-api#links) |
| The project board, with the roadmap's tickets | <https://github.com/users/tolbier/projects/1> |

## Documentation

- [The project brief](docs/CHALLENGE.md): the web client's requirements and
  constraints.
- [The roadmap](docs/REQUIREMENTS.md): the implementation steps and their
  progress.
- [The architecture](docs/ARCHITECTURE.md): structure and behavior.
- [The design decisions](docs/DECISIONS.md): the reasons behind the design.
- [Development](docs/DEVELOPMENT.md): prerequisites, configuration, running,
  commands, and the code's structure.
- [The deployment](docs/DEPLOYMENT.md): how the site is served on Cloudflare.
- [The configuration](docs/CONFIGURATION.md): the build's settings and the
  constants that could become settings.
