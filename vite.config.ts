import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Lucide icons + React 19 + all five modules sit just above Vite's 500 kB
    // default notice; keep the single-bundle offline PWA build warning-free.
    chunkSizeWarningLimit: 600,
  },
})
