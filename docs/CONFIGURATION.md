# Configuration

This document lists the settings of the web client: the one that the build
already reads, and the constants in the code that could move to the
configuration, with a recommendation for each. Step 11.3 wrote the inventory,
and the user chose what steps 11.4 and 11.5 change.

## Settings from the build

| Variable | Controls | Default | Validation |
| --- | --- | --- | --- |
| [`VITE_API_BASE_URL`](../src/config.ts#L37) | The API's base URL, without `/api` | `.env.development` and `.env.production` set it | An `http` or `https` URL; the build stops otherwise |
| [`VITE_REPO_URL`](../src/config.ts#L25) | The repository linked from every page's header | `https://github.com/tolbier/loyalty-engine-api` | An `https` URL; the page stops on load otherwise |

Vite writes a `VITE_` variable into the JavaScript when it builds the app. A
different value therefore needs a new build and a new deployment, and it is
public, as anything in the bundle. A `VITE_` variable suits what changes per
build, such as the API it talks to, not what an operator tunes at run time.

## Where each value lives

A value of the web client belongs to one of these groups:

| Kind | Where it lives | Example |
| --- | --- | --- |
| What a build or deployment chooses | A `VITE_` variable read in `src/config.ts` | The API's URL |
| A rule or setting of the API | The API, which answers with it or with an error; the client follows it | A name's length, the import limits |
| A choice of the interface | A named constant in the component that uses it | A page size, a polling interval |
| A protocol or internal detail | A private constant where it is used | Media types, the theme's storage key |

A value that mirrors the API should follow the API rather than be configured
in the client: two settings for one rule drift apart. Since API step 11.9 some
of those rules are configurable in the API, and API step 11.12 publishes the
API's limits in force in `GET /api/v1/settings`, which any authenticated
client can read. It describes the API, not the client: the client reads it to
adapt, and keeps its own choices, such as a view's page size, in its code.

## Constants in the code

Each constant gets one recommendation:

- **Move**: it changes per build or deployment, so it becomes a `VITE_`
  variable with its current value as its default.
- **Follow the API**: it mirrors a value that the API decides, which may be
  configured there; read it from the API, or stop stating it.
- **Keep**: a choice of the interface, a rule of the domain that the API
  enforces anyway, or an internal detail.

### Values that mirror the API's configuration

These repeated values that the API now reads from its environment. If the API
changed one, the client was wrong until it was rebuilt with a new number.
Steps 11.4 and 11.5 followed every recommendation, so none of them is left in
the code.

| Constant | Value | Controls | Recommendation |
| --- | --- | --- | --- |
| [`Imports` `MAX_BYTES`](../src/components/Imports.tsx#L111) until step 11.5 | 10,000,000 bytes | Rejects a larger file before uploading it | **Follow the API**: `IMPORT_MAX_BYTES` sets it there; read `imports.maxBytes` from `settings` after API step 11.12. The API rejects a larger file with `413` anyway |
| [`Imports` hint](../src/components/Imports.tsx#L139) until step 11.5 | "up to 10 MB and 50,000 lines" | The text under the file field | **Follow the API**: write it from `settings` after API step 11.12 |
| [`SignInPage` message](../src/session/SignInPage.tsx#L122) | "within 15 minutes" until step 11.4 | How long the emailed sign-in link works | **Follow the API**: `SIGN_IN_LINK_VALIDITY_MINUTES` sets it there, and the email states it; say "the link in the email works once, for a limited time" |
| [`AddEmailForm` message](../src/components/AddEmailForm.tsx#L83) | "within 15 minutes" until step 11.4 | How long the email verification link works | **Follow the API**: `EMAIL_VERIFICATION_VALIDITY_MINUTES` sets it there; word it as the sign-in message |
| [`Filters` `PARTNERS_PAGE`](../src/components/Filters.tsx#L35), [`listPrograms`](../src/sections/PartnerSection.tsx#L140), [`ImportDetails` `DOWNLOAD_PAGE`](../src/components/ImportDetails.tsx#L202) until step 11.5 | 100 | The page size of lists read whole: the partners of a filter, the programs, and the failed rows to download | **Follow the API**: `PAGE_MAX_SIZE` sets the largest page, and a smaller one makes these requests fail; read `pagination.maxSize` from `settings` after API step 11.12, or define the size once |

### Choices of the interface

| Constant | Value | Controls | Recommendation |
| --- | --- | --- | --- |
| [`ImportDetails` `REFRESH_INTERVAL`](../src/components/ImportDetails.tsx#L29) | 2 seconds | How often an import in progress is read again | **Keep**: the same in every build; section 12 replaces polling with real-time updates |
| [`Webhooks` `EVENTS_PAGE_SIZE`](../src/components/Webhooks.tsx#L32) | 20 | The deliveries per page of the webhook view | **Keep**: fits the view; the other lists use the API's default size |
| [`shouldRetry`](../src/queries/queryClient.ts#L11) | 1 retry | Retries a read that got no response | **Keep**: internal; writes are never retried |
| [`useSession` `staleTime`](../src/session/useSession.ts#L25) | Never stale | The session is read once and changed by sign-in and sign-out | **Keep**: internal |

### Rules of the domain

The API enforces these and answers `422` naming the field. The client checks
them first only to show the error sooner.

| Constant | Value | Controls | Recommendation |
| --- | --- | --- | --- |
| [`NewApiKey` `MAX_NAME_LENGTH`](../src/components/NewApiKey.tsx#L17), [`EnrolmentForm` `MAX_LENGTH`](../src/components/EnrolmentForm.tsx#L17), [`OnboardingForm` `MAX_LENGTH`](../src/components/OnboardingForm.tsx#L16) | 100 characters | The longest name of a key, a member, a partner, or a program | **Keep**: a rule of the domain, with a database check in the API |
| [`OnboardingForm` `CURRENCY_FORMAT`](../src/components/OnboardingForm.tsx#L17) | 2 to 10 capital letters or digits | A partner's currency code | **Keep**: a rule of the domain |
| [`EnrolmentForm` `EMAIL_FORMAT`](../src/components/EnrolmentForm.tsx#L19), [`OnboardingForm`](../src/components/OnboardingForm.tsx#L18) | `name@host.domain` | A plausible email before sending it | **Keep**: the API validates the email |
| [`TransactionForm` `POSITIVE_INTEGER`](../src/components/TransactionForm.tsx#L32) | A whole number above 0 | A movement's amount | **Keep**: a rule of the domain; the API also caps it |
| [`Webhooks` `validFailureRate`](../src/components/Webhooks.tsx#L89) | 0 to 100 | The demo receiver's failure rate | **Keep**: a percentage |

### Deployment and internal details

| Constant | Value | Controls | Recommendation |
| --- | --- | --- | --- |
| `RepoLink` `REPO_URL` | `https://github.com/tolbier/loyalty-engine-api` | The repository linked from every page's header | **Moved** in step 11.4 to `VITE_REPO_URL` (D27) |
| [`theme` `STORAGE_KEY`](../src/theme/theme.ts#L7) | `theme` | Where the chosen theme is stored in the browser | **Keep**: internal |
| [`client` media types](../src/api/client.ts#L79) | `application/vnd.api+json`, `application/jsonl` | The documents the API exchanges | **Keep**: the protocol |

The sample values of the request examples and of the import example, such as
an amount of 100, document the API and stay as they are.

## Summary

Only `REPO_URL` changes per deployment, and it is the one recommended to move.
The values that mirror the API's configuration should not become `VITE_`
variables: they belong to the API, and the client should follow them, reading
the published ones from `settings` after API step 11.12 and stating
the validities of links without a number.

## The choice for steps 11.4 and 11.5

The user accepted the recommendations:

- Step 11.4 reads `REPO_URL` from `VITE_REPO_URL`, and the sign-in and email
  verification messages state that the link works once, for a limited time,
  without a number.
- Step 11.5, after API step 11.12, reads the import limits and the largest
  page from `GET /api/v1/settings`, for the check and the hint of the import
  form and for the lists read whole.
- The rest stays in the code.

## Limits followed from the API

Since step 11.5 the client reads `GET /api/v1/settings` once per page load,
through [`queries/settings.ts`](../src/queries/settings.ts), and keeps it for
the session; a new value of the API applies after a reload, without a new
build (D28):

| Setting | Used for |
| --- | --- |
| `imports.maxBytes` | The import form rejects a larger file before sending it, and its hint states the size |
| `imports.maxLines` | The import form's hint states the number of lines; the API checks them |
| `pagination.maxSize` | The page size of the lists read whole: the partners of the operator's filters, the partner's programs, and the failed rows of an import to download |

Until the settings load, or if they cannot be read, the import form states no
limit and sends any file, which the API checks anyway, and the lists read
whole wait for the size. The client ignores the other settings.
