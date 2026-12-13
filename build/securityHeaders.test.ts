import { describe, expect, it } from 'vitest'
import { securityHeaders } from './securityHeaders.ts'

const html = `<!doctype html><html><head><script>
  applyTheme()
</script></head><body><script type="module" src="/assets/index.js"></script></body></html>`

function header(text: string, name: string): string | undefined {
  return text
    .split('\n')
    .find((line) => line.trimStart().startsWith(`${name}: `))
    ?.split(': ')
    .slice(1)
    .join(': ')
}

describe('securityHeaders', () => {
  it('[FE_11_7] sends every header with every path of the site', () => {
    const text = securityHeaders(html, 'https://api.example.com/')

    expect(text.split('\n')[0]).toBe('/*')
    expect(header(text, 'Strict-Transport-Security')).toBe('max-age=31536000')
    expect(header(text, 'X-Content-Type-Options')).toBe('nosniff')
    expect(header(text, 'X-Frame-Options')).toBe('DENY')
    expect(header(text, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin')
  })

  it("[FE_11_7] lets the policy run only the site's scripts and the inline theme script, by its hash", () => {
    const policy = header(securityHeaders(html, 'https://api.example.com/'), 'Content-Security-Policy')
    const hash = 'sha256-X6wHS9aQqubpTm9QvVSf6GHTIpzCxYGaY1z0pGdf1o4='

    expect(policy).toContain(`script-src 'self' '${hash}';`)
    expect(policy).not.toContain('unsafe-inline')
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).toContain("object-src 'none'")
  })

  it("[FE_11_7] lets the app reach only its own origin and the API's", () => {
    const policy = header(securityHeaders(html, 'https://api.example.com/v1'), 'Content-Security-Policy')

    expect(policy).toContain("connect-src 'self' https://api.example.com;")
    expect(policy).toContain("default-src 'self'")
  })
})
