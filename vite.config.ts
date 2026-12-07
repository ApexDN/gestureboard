import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/**
 * MediaPipe's bundled runtime ships an anonymous usage logger that POSTs to
 * Google. We do not want that (and we do not need any network at runtime), so
 * the production build gets a CSP that hard-blocks every outbound connection.
 * Dev is left alone because Vite's HMR needs inline scripts and websockets.
 */
const runtimeCsp = `default-src 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'`

function cspPlugin(): Plugin {
  return {
    name: 'gestureboard-csp',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: runtimeCsp },
          injectTo: 'head-prepend',
        },
      ]
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cspPlugin()],
  server: { host: true },
})
