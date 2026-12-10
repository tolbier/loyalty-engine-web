import { useId } from 'react'
import { apiBaseUrl } from '../config.ts'
import { importExample } from './importExample.ts'

/** A task of the partner's API, with its curl command. */
type Example = { title: string; command: string }

const auth = '-H "Authorization: Bearer $LOYALTY_API_KEY"'

/** A read: the path's resource or list, with the key. */
const get = (title: string, path: string): Example => ({
  title,
  command: `curl "$LOYALTY_API${path}" ${auth}`,
})

/**
 * A document for a single-quoted shell argument, whose `"$VARIABLE"` values
 * leave the quotes, so the shell fills them in.
 */
const shellJson = (body: object) => JSON.stringify(body).replace(/"\$([A-Z_]+)"/g, `"'"$$$1"'"`)

/**
 * A write, with its JSON:API document when it has one and, when it moves
 * points, a fresh `Idempotency-Key`, so a retry returns the same transaction.
 */
function post(title: string, path: string, options: { body?: object; idempotent?: boolean } = {}): Example {
  const lines = [`curl -X POST "$LOYALTY_API${path}" ${auth}`]
  if (options.body) lines.push('  -H "Content-Type: application/vnd.api+json"')
  if (options.idempotent) lines.push('  -H "Idempotency-Key: $(uuidgen)"')
  if (options.body) lines.push(`  -d '${shellJson(options.body)}'`)
  return { title, command: lines.join(' \\\n') }
}

/** Writes a file to import, in the currency of `CURRENCY`, and uploads it. */
const uploadCommand = `cat > import.jsonl <<END
${importExample('$CURRENCY')}END
curl -X POST "$LOYALTY_API/api/v1/imports" ${auth} \\
  -H "Content-Type: application/jsonl" \\
  --data-binary @import.jsonl`

const movement = { data: { type: 'transactions', attributes: { amount: 100, currency: '$CURRENCY' } } }

/** Every task the partner's API offers (API D47), by group, in the order a system meets them. */
const GROUPS: { title: string; examples: Example[] }[] = [
  {
    title: 'Programs and members',
    examples: [
      get('List your programs', '/api/v1/programs'),
      post('Enrol a member', '/api/v1/members', {
        body: {
          data: {
            type: 'members',
            attributes: { customerReference: 'CUST-0042', name: 'Ada Lovelace', email: 'ada@example.com' },
          },
        },
      }),
      get('List your members', '/api/v1/members'),
      get('Fetch a member', '/api/v1/members/$MEMBER_ID'),
      get("List a member's wallets", '/api/v1/members/$MEMBER_ID/wallets'),
    ],
  },
  {
    title: 'Points',
    examples: [
      post('Earn points', '/api/v1/wallets/$WALLET_ID/earn', { body: movement, idempotent: true }),
      post('Redeem points', '/api/v1/wallets/$WALLET_ID/redeem', { body: movement, idempotent: true }),
      post('Reverse a transaction', '/api/v1/transactions/$TRANSACTION_ID/reversal', {
        body: { data: { type: 'transactions', attributes: { reason: 'customer_request' } } },
        idempotent: true,
      }),
    ],
  },
  {
    title: 'Transactions and activity',
    examples: [
      get('List your transactions', '/api/v1/transactions'),
      get('Fetch a transaction', '/api/v1/transactions/$TRANSACTION_ID'),
      get("List a wallet's transactions", '/api/v1/wallets/$WALLET_ID/transactions'),
      get('Summarize your activity', '/api/v1/activity'),
    ],
  },
  {
    title: 'Imports',
    examples: [
      { title: 'Upload a file of customers and operations', command: uploadCommand },
      get('List your imports', '/api/v1/imports'),
      get('Show an import', '/api/v1/imports/$IMPORT_ID'),
      // The brackets encoded, which curl would expand.
      get("List an import's failed rows", '/api/v1/imports/$IMPORT_ID/rows?filter%5Bstatus%5D=failed'),
    ],
  },
  {
    title: 'Webhooks',
    examples: [
      get('List your webhook events', '/api/v1/webhook-events'),
      get('Show a webhook event with its attempts', '/api/v1/webhook-events/$EVENT_ID'),
      post('Redeliver a failed webhook event', '/api/v1/webhook-events/$EVENT_ID/redelivery'),
    ],
  },
]

/**
 * curl examples of every task of the partner's API: the key, a key just
 * created or one to fill in, and the API's URL exported once, and each task's
 * command over them, with the ids it needs as shell variables to fill in, by
 * group, only the first open, so the page stays short.
 */
export function ApiKeyExamples({ secret }: { secret?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="api-key-examples">
      <h3 id={id}>{secret ? 'Try the new key' : 'Call the API'}</h3>
      <p>
        Export {secret ? 'the key' : 'one of your keys'} and the API's URL, then run any task, setting the ids
        and the currency it names, such as <code>WALLET_ID</code> or <code>CURRENCY</code>, first.
      </p>
      <pre>
        <code>{`export LOYALTY_API_KEY=${secret ?? 'your-api-key'}\nexport LOYALTY_API=${apiBaseUrl}`}</code>
      </pre>
      {GROUPS.map((group, index) => (
        <details key={group.title} open={index === 0}>
          <summary>{group.title}</summary>
          {group.examples.map(({ title, command }) => (
            <div key={title}>
              <h4>{title}</h4>
              <pre>
                <code>{command}</code>
              </pre>
            </div>
          ))}
        </details>
      ))}
    </section>
  )
}
