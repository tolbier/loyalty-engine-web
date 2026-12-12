import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

/** The token of an emailed link, which the API puts in the fragment (API D44). */
function tokenFrom(hash: string): string | null {
  return new URLSearchParams(hash.replace(/^#/, '')).get('token')
}

/**
 * Sends the token of each link that opens the page, once, and drops it from
 * the address. A link pasted into the address bar of the open page changes
 * only the fragment, so the browser does not reload: the token is read
 * whenever the fragment changes, not only when the page mounts. Returns
 * whether the page got a token.
 */
export function useLinkToken(send: (token: string) => void): boolean {
  const location = useLocation()
  const navigate = useNavigate()
  const token = tokenFrom(location.hash)
  // A link works once, so the token last sent is never sent again, even when
  // StrictMode runs the effect twice.
  const sent = useRef<string | null>(null)
  const [received, setReceived] = useState(token !== null)

  useEffect(() => {
    if (!token || sent.current === token) return
    sent.current = token
    setReceived(true)
    navigate(location.pathname, { replace: true })
    send(token)
  }, [token, navigate, location.pathname, send])

  return received
}
