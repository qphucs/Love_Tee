import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, '..'), '')
  const localEnv = loadEnv(mode, __dirname, '')
  const clientId = process.env.VITE_GOOGLE_CLIENT_ID || localEnv.VITE_GOOGLE_CLIENT_ID || rootEnv.VITE_GOOGLE_CLIENT_ID || ''

  return {
    plugins: [react()],
    envDir: path.resolve(__dirname, '..'),
    define: {
      'import.meta.env.VITE_GOOGLE_CLIENT_ID': JSON.stringify(clientId),
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      },
    },
    preview: {
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
      },
    },
  }
})

