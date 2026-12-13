// Writes the `_headers` file that Cloudflare Workers assets sends with every
// response (step 11.7, D30). The Content Security Policy depends on the build:
// requests may reach the API of VITE_API_BASE_URL, and the only inline script
// allowed is the one the built index.html holds, by its hash.
import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

/** The `_headers` text for a built index.html and the API it calls. */
export function securityHeaders(html: string, apiBaseUrl: string): string {
  const policy = [
    "default-src 'self'",
    `script-src 'self' ${inlineScriptHashes(html).join(' ')}`.trimEnd(),
    "style-src 'self'",
    `connect-src 'self' ${new URL(apiBaseUrl).origin}`,
    "img-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')

  return [
    '/*',
    `  Content-Security-Policy: ${policy}`,
    '  Strict-Transport-Security: max-age=31536000',
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '',
  ].join('\n')
}

function inlineScriptHashes(html: string): string[] {
  return Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), ([, script]) => {
    return `'sha256-${createHash('sha256').update(script).digest('base64')}'`
  })
}

/** Emits `_headers` beside the built index.html. */
export function securityHeadersPlugin(apiBaseUrl: string | undefined): Plugin {
  return {
    name: 'security-headers',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html']
      if (!apiBaseUrl) this.error('VITE_API_BASE_URL is not set')
      if (index?.type !== 'asset') this.error('the build has no index.html')
      this.emitFile({
        type: 'asset',
        fileName: '_headers',
        source: securityHeaders(String(index.source), apiBaseUrl),
      })
    },
  }
}
