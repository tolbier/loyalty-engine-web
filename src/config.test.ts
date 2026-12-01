import { describe, expect, it } from 'vitest'
import { readApiBaseUrl } from './config.ts'

describe('readApiBaseUrl', () => {
  it('reads the base URL from VITE_API_BASE_URL', () => {
    expect(readApiBaseUrl({ VITE_API_BASE_URL: 'http://localhost:4000' })).toBe(
      'http://localhost:4000',
    )
  })

  it('removes trailing slashes so paths can be appended', () => {
    expect(
      readApiBaseUrl({ VITE_API_BASE_URL: 'https://api.example.com/' }),
    ).toBe('https://api.example.com')
  })

  it.each([undefined, '', '   '])(
    'rejects a missing value (%j)',
    (value) => {
      expect(() => readApiBaseUrl({ VITE_API_BASE_URL: value })).toThrow(
        'VITE_API_BASE_URL is not set',
      )
    },
  )

  it.each(['localhost:4000', 'not a url', 'ftp://example.com'])(
    'rejects a value that is not an http(s) URL (%j)',
    (value) => {
      expect(() => readApiBaseUrl({ VITE_API_BASE_URL: value })).toThrow(
        'VITE_API_BASE_URL must be an http(s) URL',
      )
    },
  )
})
