import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // During development, anything under /api goes to the Express server (server/).
    proxy: {
      '/api': { target: 'http://localhost:3000', ws: true }, // ws: the live channel's WebSocket
    },
  },
})
