import { createRequire } from 'node:module'
import tailwindcss from '@tailwindcss/vite'

// Slipstream: one Nuxt app. The browser app is a SPA (ssr: false); the API lives in server/api/v1
// as Nitro routes, and background jobs start from a Nitro plugin.
const WORKSPACE = ['@eq/core', '@eq/shared', '@eq/sim']
const rpcClientEntry = createRequire(import.meta.url).resolve('jayson/lib/client/browser/index.js')

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false,
  devtools: { enabled: false },
  telemetry: false,
  css: ['~/assets/css/main.css'],
  devServer: { host: '127.0.0.1', port: 5174 },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Slipstream · How deep is your exit?',
      bodyAttrs: { class: 'bg-page text-ink' },
      meta: [
        {
          name: 'description',
          content:
            'Explore Solana liquidity and estimate what your position could sell for. Powered by CoinGecko API.',
        },
        { name: 'color-scheme', content: 'dark' },
      ],
      link: [{ rel: 'icon', href: '/favicon.svg?v=arus', type: 'image/svg+xml' }],
    },
  },
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: { exclude: WORKSPACE },
  },
  build: { transpile: WORKSPACE },
  nitro: {
    preset: 'node-server',
    // The workspace packages export raw TypeScript: bundle them instead of loading them from node_modules.
    externals: { inline: WORKSPACE },
    // Nitro matches alias prefixes, including the file path it traces on Linux.
    alias: {
      'jayson/lib/client/browser/index.js': rpcClientEntry,
      'jayson/lib/client/browser': rpcClientEntry,
    },
    esbuild: { options: { target: 'es2022' } },
  },
  typescript: {
    tsConfig: { compilerOptions: { allowImportingTsExtensions: true, noUncheckedIndexedAccess: true } },
    nodeTsConfig: { compilerOptions: { allowImportingTsExtensions: true } },
    sharedTsConfig: { compilerOptions: { allowImportingTsExtensions: true } },
  },
})
