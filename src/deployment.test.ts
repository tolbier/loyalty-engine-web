/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readApiBaseUrl } from './config.ts'

// The session cookie of sign-in needs the app and the API on one site.
const SITE = 'tolbier.com'
const APP_HOST = 'app.loyalty-engine.tolbier.com'
const API_HOST = 'api.loyalty-engine.tolbier.com'

/** The routes of wrangler.jsonc, read after removing its comments. */
function workerRoutes(source: string): { pattern: string; custom_domain?: boolean }[] {
  const json = source.replace(/^\s*\/\/.*$/gm, '')
  return JSON.parse(json).routes ?? []
}

const productionEnv = readFileSync('.env.production', 'utf8')
const wranglerConfig = readFileSync('wrangler.jsonc', 'utf8')

/** A variable of .env.production, which `vite build` reads, ignoring the test environment. */
function envValue(name: string): string | undefined {
  return productionEnv
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.startsWith(`${name}=`))
    ?.slice(name.length + 1)
}

describe('the production deployment', () => {
  it('[FE_5_1] calls the API at api. of the project domain over https', () => {
    const url = new URL(readApiBaseUrl({ VITE_API_BASE_URL: envValue('VITE_API_BASE_URL') }))

    expect(url.protocol).toBe('https:')
    expect(url.host).toBe(API_HOST)
  })

  it('[FE_5_1] serves the app at app. of the project domain, a custom domain of the Worker', () => {
    expect(workerRoutes(wranglerConfig)).toContainEqual({ pattern: APP_HOST, custom_domain: true })
  })

  it('[FE_5_1] keeps the app and the API on the same site, for the session cookie', () => {
    expect(APP_HOST.endsWith(`.${SITE}`) && API_HOST.endsWith(`.${SITE}`)).toBe(true)
  })
})
