import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src/client',
  plugins: [react()],
  build: { outDir: '../../dist', emptyOutDir: true },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // Keeps the page's own address on requests, which the server checks before it saves anything.
    proxy: { '/api/': { target: 'http://127.0.0.1:3001', changeOrigin: false } }
  }
})
