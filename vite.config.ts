import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'

const GEMINI_API_TARGET = 'https://generativelanguage.googleapis.com'
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite'

/**
 * Same-origin proxy for the Google Gemini API. The API key is read
 * server-side from `.env.local` (never a `VITE_*` variable) and injected here
 * as the `x-goog-api-key` header, so it never reaches the browser bundle.
 */
function geminiProxy(apiKey: string): Record<string, ProxyOptions> {
  return {
    '/gemini-api': {
      target: GEMINI_API_TARGET,
      changeOrigin: true,
      secure: true,
      rewrite: (path) => path.replace(/^\/gemini-api/, ''),
      headers: apiKey ? { 'x-goog-api-key': apiKey } : {},
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const geminiApiKey = env.GEMINI_API_KEY?.trim() ?? ''
  const geminiModel = env.GEMINI_MODEL?.trim() || FALLBACK_GEMINI_MODEL
  const proxy = geminiProxy(geminiApiKey)

  return {
    plugins: [react(), tailwindcss()],
    server: { proxy },
    preview: { proxy },
    // Only the non-secret default model name is exposed to the client; the
    // API key stays strictly in the proxy configuration above.
    define: {
      __GEMINI_DEFAULT_MODEL__: JSON.stringify(geminiModel),
    },
    build: {
      // Lucide icons + React 19 + all modules sit just above Vite's 500 kB
      // default notice; keep the single-bundle offline PWA build warning-free.
      chunkSizeWarningLimit: 600,
    },
  }
})
