import {fileURLToPath} from 'node:url'
import {loadEnv} from 'vite'
import {defineConfig} from 'vitest/config'
import {serviceWorker} from './src/pwa/plugin.ts'

const path = (file: string): string => fileURLToPath(new URL(file, import.meta.url))

export default defineConfig(({mode}) => {
  const {VITE_RELAY_URL} = loadEnv(mode, process.cwd())
  return {
    // Relative paths keep the site working under any repository name on Pages.
    base: './',
    plugins: [serviceWorker()],
    resolve: {
      alias: {
        // Public relays by default. Set VITE_RELAY_URL to use your own relay instead.
        '#strategy': path(VITE_RELAY_URL ? './src/network/strategy.relay.ts' : './src/network/strategy.public.ts')
      }
    },
    build: {
      target: 'es2022',
      outDir: mode === 'e2e' ? 'dist-e2e' : 'dist'
    },
    test: {
      include: ['tests/unit/**/*.test.ts']
    }
  }
})
