type ApiEnv = { VITE_API_BASE_URL?: string }

export function readApiBaseUrl(env: ApiEnv): string {
  const value = env.VITE_API_BASE_URL?.trim()

  if (!value) {
    throw new Error(
      'VITE_API_BASE_URL is not set; copy .envrc.example to .envrc and run direnv allow',
    )
  }

  if (!URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
    throw new Error(`VITE_API_BASE_URL must be an http(s) URL, got "${value}"`)
  }

  return value.replace(/\/+$/, '')
}

export const apiBaseUrl = readApiBaseUrl(import.meta.env)
