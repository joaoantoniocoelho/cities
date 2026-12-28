import { defineConfig } from 'cf/config'

// Static files only: no Worker script runs. `npm run deploy` uploads dist/.
export default defineConfig({
  worker: {
    name: 'cities',
    compatibilityDate: '2026-12-01',
    domains: ['cities.joaostoll.com'],
    assets: { htmlHandling: 'auto-trailing-slash', notFoundHandling: '404-page' },
  },
})
