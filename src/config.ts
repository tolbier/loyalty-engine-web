type ApiEnv = { VITE_API_BASE_URL?: string }
type RepoEnv = { VITE_REPO_URL?: string }

/** The project's main repository, the API's, whose README links the rest. */
export const DEFAULT_REPO_URL = 'https://github.com/tolbier/loyalty-engine-api'

export function readApiBaseUrl(env: ApiEnv): string {
  const value = env.VITE_API_BASE_URL?.trim()

  if (!value) {
    throw new Error('VITE_API_BASE_URL is not set; see .env.development and .env.production')
  }

  if (!URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
    throw new Error(`VITE_API_BASE_URL must be an http(s) URL, got "${value}"`)
  }

  return value.replace(/\/+$/, '')
}

/**
 * The repository that the header links to, from VITE_REPO_URL: a fork's build
 * points to its own. Unset or empty, it is the project's.
 */
export function readRepoUrl(env: RepoEnv): string {
  const value = env.VITE_REPO_URL?.trim()

  if (!value) return DEFAULT_REPO_URL

  if (!URL.canParse(value) || new URL(value).protocol !== 'https:') {
    throw new Error(`VITE_REPO_URL must be an https URL, got "${value}"`)
  }

  return value
}

export const apiBaseUrl = readApiBaseUrl(import.meta.env)
export const repoUrl = readRepoUrl(import.meta.env)
