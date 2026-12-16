import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  // GitHub Pages serves project sites below /<repository>/ rather than at /.
  base: mode === 'github-pages' ? '/three-roads/' : '/',
  resolve: {
    alias: {
      '@three-roads/core': new URL('../../packages/core/src/index.ts', import.meta.url).pathname,
      '@three-roads/mesher': new URL('../../packages/mesher/src/index.ts', import.meta.url).pathname,
      '@three-roads/cdt': new URL('../../packages/cdt/src/index.ts', import.meta.url).pathname,
    },
  },
}))
