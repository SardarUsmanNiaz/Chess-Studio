import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const isolated = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { headers: isolated, strictPort: true },
  preview: { headers: isolated, strictPort: true },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react-runtime'
          if (id.includes('/node_modules/chess.js/') || id.includes('/node_modules/chessops/')) return 'chess-rules'
          const volume = id.match(/\/data\/openings\/catalog-([a-e])\.json$/)?.[1]
          if (volume) return volume <= 'c' ? 'opening-catalog-abc' : 'opening-catalog-de'
        },
      },
    },
  },
  test: { include: ['src/tests/**/*.test.ts'] },
})
