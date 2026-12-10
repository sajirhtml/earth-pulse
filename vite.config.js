import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Live aircraft (features/air). Free readsb-style ADS-B feeds, no key needed.
      '/api/aircraft/adsbfi': {
        target: 'https://opendata.adsb.fi',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/aircraft\/adsbfi/, '/api/v2'),
      },
      '/api/aircraft/adsblol': {
        target: 'https://api.adsb.lol',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/aircraft\/adsblol/, '/v2'),
      },
    },
  },
})
