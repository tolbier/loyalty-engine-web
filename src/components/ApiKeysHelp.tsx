import { Link } from 'react-router'
import { ApiKeyExamples } from './ApiKeyExamples.tsx'

/**
 * How a partner's systems call its API with any of its keys (API D47): the
 * same curl examples a new key shows, with the key to fill in, so they stay
 * at hand after the key is stored.
 */
export function ApiKeysHelp() {
  return (
    <section aria-labelledby="api-keys-help-heading">
      <h2 id="api-keys-help-heading">Calling the partner API</h2>
      <p>
        Every request sends one of your API keys in <code>Authorization: Bearer</code>. A key's secret shows
        only when it is created; use the one your systems stored.
      </p>
      <p>
        <Link to=".." relative="path">
          Back to API keys
        </Link>
      </p>
      <ApiKeyExamples />
    </section>
  )
}
