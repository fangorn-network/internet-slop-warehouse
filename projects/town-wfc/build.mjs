import { build } from 'esbuild'
const R = '../../parts/upstream/vibe-stack-three-roads/packages'
await build({
  entryPoints: ['src/road-network-entry.ts'], bundle: true, format: 'esm', platform: 'neutral',
  mainFields: ['module','main'], minify: !process.env.DEV, legalComments: 'eof', outfile: 'dist/road-network.js',
  alias: { '@three-roads/core': R + '/core/src/index.ts', '@three-roads/mesher': R + '/mesher/src/index.ts', '@three-roads/cdt': R + '/cdt/src/index.ts' },
  metafile: true, nodePaths: [process.cwd() + '/node_modules'], logLevel: 'warning',
}).then(r => console.log('bytes', Object.values(r.metafile.outputs)[0].bytes))
