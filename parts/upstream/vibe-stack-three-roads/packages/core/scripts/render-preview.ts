import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { visualGermanRoadScenarios } from '../src/scenarios/german-road-scenarios.ts'
import { renderScenarioSvgCorpus } from '../src/svg/scenario-svg-corpus.ts'
import { SVG_RENDER_PRESETS, SVG_RENDER_PRESET_LABELS, type SvgRenderPreset } from '../src/svg/svg-render-presets.ts'
import type { SvgRenderOptions } from '../src/svg/svg-renderer.ts'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const outputDir = join(scriptDir, '../../../demos/svg-gallery/public/cases')
const pngDir = join(outputDir, 'png')
const thumbWidth = 520
const thumbHeight = 300
const columns = 3

interface PreviewSet {
  id: string
  label: string
  options: SvgRenderOptions
}

interface PreviewSetResult {
  id: string
  label: string
  prefix: string
  corpus: ReturnType<typeof renderScenarioSvgCorpus>
}

const previewSets: PreviewSet[] = [
  {
    id: 'surface',
    label: 'Road surfaces',
    options: {
      inferConflictZones: false,
      layers: {
        referenceLines: false,
        laneBoundaries: false,
        connectorRoads: false,
        laneLinks: false,
        laneCenterlines: false,
        laneSurfaces: true,
        roadSurfaces: true,
        junctionSurfaces: false,
        junctionAssemblies: true,
        junctionMovementSurfaces: false,
        junctionPortals: false,
        conflictZones: false,
        markings: true,
        islands: true,
        objects: true,
        elevationLabels: false,
      },
    },
  },
  ...SVG_RENDER_PRESETS.map((preset) => ({
    id: preset,
    label: SVG_RENDER_PRESET_LABELS[preset],
    options: preset === 'full' ? { layers: { laneCenterlines: false } } : { preset },
  })),
]

const results: PreviewSetResult[] = []
for (const set of previewSets) {
  results.push(await writePreviewSet(set))
}

writeFileSync(join(outputDir, 'index.html'), indexHtml(results))

async function writePreviewSet(set: PreviewSet): Promise<PreviewSetResult> {
  const setOutputDir = set.id === 'full' ? outputDir : join(outputDir, set.id)
  const setPngDir = set.id === 'full' ? pngDir : join(setOutputDir, 'png')
  mkdirSync(setPngDir, { recursive: true })

  const corpus = renderScenarioSvgCorpus(visualGermanRoadScenarios, {
    ...set.options,
    step: set.options.step ?? 1,
    padding: set.options.padding ?? 4,
  })
  const pngPaths: string[] = []

  for (const item of corpus) {
    const svgPath = join(setOutputDir, `${item.id}.svg`)
    const pngPath = join(setPngDir, `${item.id}.png`)
    writeFileSync(svgPath, item.svg)
    await sharp(Buffer.from(item.svg))
      .flatten({ background: '#f8fafc' })
      .resize({ width: thumbWidth, height: thumbHeight, fit: 'contain', background: '#f8fafc' })
      .png()
      .toFile(pngPath)
    pngPaths.push(pngPath)
  }

  await writeContactSheet(pngPaths, setPngDir)
  return {
    id: set.id,
    label: set.label,
    prefix: set.id === 'full' ? './' : `./${set.id}/`,
    corpus,
  }
}

async function writeContactSheet(paths: string[], targetPngDir: string): Promise<void> {
  const rows = Math.ceil(paths.length / columns)
  const images = await Promise.all(paths.map((path) => sharp(path).png().toBuffer()))
  await sharp({
    create: {
      width: columns * thumbWidth,
      height: rows * thumbHeight,
      channels: 4,
      background: '#f8fafc',
    },
  })
    .composite(images.map((input, index) => ({
      input,
      left: (index % columns) * thumbWidth,
      top: Math.floor(index / columns) * thumbHeight,
    })))
    .png()
    .toFile(join(targetPngDir, 'contact-sheet.png'))
}

function indexHtml(sets: PreviewSetResult[]): string {
  const nav = sets.map((set) => `<a href="#${escapeHtml(set.id)}">${escapeHtml(set.label)}</a>`).join('')
  const sections = sets.map((set) => `
    <section id="${escapeHtml(set.id)}">
      <h2>${escapeHtml(set.label)}</h2>
      <a class="sheet" href="${set.prefix}png/contact-sheet.png">contact sheet</a>
      <div class="grid">${set.corpus.map((item) => `
        <figure>
          <img src="${set.prefix}png/${item.id}.png" alt="${escapeHtml(item.name)}" />
          <figcaption>
            <span>${escapeHtml(item.name)}${item.diagnostics.length ? ` (${item.diagnostics.length} diagnostics)` : ''}</span>
            <a href="${set.prefix}${item.id}.svg">svg</a>
          </figcaption>
        </figure>
      `).join('\n')}</div>
    </section>
  `).join('\n')

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Road core preview</title>
  <style>
    body { margin: 0; background: #f8fafc; color: #0f172a; font: 14px system-ui, sans-serif; }
    main { max-width: 1440px; margin: 0 auto; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 16px; }
    nav { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 20px; }
    nav a, .sheet, figcaption a { color: #0369a1; text-decoration: none; }
    section { margin: 0 0 32px; }
    h2 { font-size: 16px; margin: 0 0 8px; }
    .sheet { display: inline-block; margin: 0 0 12px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 16px; }
    figure { margin: 0; background: white; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; }
    img { display: block; width: 100%; height: 260px; object-fit: contain; background: #f8fafc; }
    figcaption { display: flex; justify-content: space-between; gap: 8px; padding: 10px 12px; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <main>
    <h1>Road core visual scenarios</h1>
    <nav>${nav}</nav>
    ${sections}
  </main>
</body>
</html>`
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
