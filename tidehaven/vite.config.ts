import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  optimizeDeps: { noDiscovery: true, include: ['three', 'lucide', 'three/addons/utils/BufferGeometryUtils.js'] },
  build: { chunkSizeWarningLimit: 800 },
})
