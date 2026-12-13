import { describe, expect, it } from 'vitest'
import { DEFAULT_REPO_URL, readApiBaseUrl, readRepoUrl } from './config.ts'

describe('readApiBaseUrl', () => {
  it('[FE_1_2] reads the base URL from VITE_API_BASE_URL', () => {
    expect(readApiBaseUrl({ VITE_API_BASE_URL: 'http://localhost:4000' })).toBe('http://localhost:4000')
  })

  it('[FE_1_2] removes trailing slashes so paths can be appended', () => {
    expect(readApiBaseUrl({ VITE_API_BASE_URL: 'https://api.example.com/' })).toBe('https://api.example.com')
  })

  it.each([undefined, '', '   '])('[FE_1_2] rejects a missing value (%j)', (value) => {
    expect(() => readApiBaseUrl({ VITE_API_BASE_URL: value })).toThrow('VITE_API_BASE_URL is not set')
  })

  it.each(['localhost:4000', 'not a url', 'ftp://example.com'])(
    '[FE_1_2] rejects a value that is not an http(s) URL (%j)',
    (value) => {
      expect(() => readApiBaseUrl({ VITE_API_BASE_URL: value })).toThrow(
        'VITE_API_BASE_URL must be an http(s) URL',
      )
    },
  )
})

describe('readRepoUrl', () => {
  it.each([undefined, '', '   '])(
    '[FE_11_4] links the project repository when VITE_REPO_URL is unset (%j)',
    (value) => {
      expect(readRepoUrl({ VITE_REPO_URL: value })).toBe('https://github.com/tolbier/loyalty-engine-api')
      expect(DEFAULT_REPO_URL).toBe('https://github.com/tolbier/loyalty-engine-api')
    },
  )

  it('[FE_11_4] reads a fork repository from VITE_REPO_URL', () => {
    expect(readRepoUrl({ VITE_REPO_URL: ' https://github.com/someone/loyalty-engine-api ' })).toBe(
      'https://github.com/someone/loyalty-engine-api',
    )
  })

  it.each(['github.com/someone/repo', 'http://github.com/someone/repo', 'javascript:alert(1)'])(
    '[FE_11_4] rejects a value that is not an https URL (%j)',
    (value) => {
      expect(() => readRepoUrl({ VITE_REPO_URL: value })).toThrow('VITE_REPO_URL must be an https URL')
    },
  )
})
