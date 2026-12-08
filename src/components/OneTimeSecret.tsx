type Props = {
  /** What the secret is, such as "Key Shop" or "Signing secret". */
  label: string
  secret: string
  /** What else the user should know, such as that the previous secret stops working. */
  note?: string
  onStored: () => void
}

/**
 * A secret the API shows once, a new API key or a rotated webhook secret: on
 * screen, with a copy button and a warning, until the user says it is stored.
 * The caller keeps it in component state only, never in a cache.
 */
export function OneTimeSecret({ label, secret, note, onStored }: Props) {
  return (
    <div role="status">
      <p>
        {label}: <code>{secret}</code>{' '}
        <button type="button" onClick={() => navigator.clipboard?.writeText(secret)}>
          Copy
        </button>
      </p>
      <p>Copy it now: it will not be shown again.{note && ` ${note}`}</p>
      <button type="button" onClick={onStored}>
        I have stored it
      </button>
    </div>
  )
}
