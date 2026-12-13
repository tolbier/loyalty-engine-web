/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { securityHeadersPlugin } from './build/securityHeaders.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), securityHeadersPlugin(loadEnv(mode, process.cwd()).VITE_API_BASE_URL)],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    env: { VITE_API_BASE_URL: 'http://api.test' },
  },
}))
