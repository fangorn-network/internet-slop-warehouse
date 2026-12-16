import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { compileRoadNetwork } from '../src/compiler/compile-road-network.ts'
import { canonicalAuthoringScenarios } from '../src/scenarios/canonical-authoring-scenarios.ts'
import { renderRoadNetworkSvg, type SvgRenderOptions } from '../src/svg/svg-renderer.ts'
import { MATERIAL_PREVIEW_BACKGROUND } from '../src/svg/svg-surface-palette.ts'
import { stToWorld } from '../src/geometry/reference-line.ts'

const outputDir = join(import.meta.dir, '../../../demos/svg-gallery/public/cases/canonical')
const variants: Array<{ id: string; options: SvgRenderOptions }> = [
  { id: 'base', options: { preset: 'base', step: 0.5, padding: 4 } },
  { id: 'topology', options: { preset: 'topology', step: 0.5, padding: 4 } },
  { id: 'movements', options: { preset: 'movements', step: 0.5, padding: 4 } },
  { id: 'conflicts', options: { preset: 'conflicts', step: 0.5, padding: 4 } },
]

mkdirSync(outputDir, { recursive: true })
const arguments_ = process.argv.slice(2)
const svgOnly = arguments_.includes('--svg-only')
const variantFilter = arguments_.find((argument) => argument.startsWith('--variant='))?.slice('--variant='.length)
const scenarioFilter = arguments_.find((argument) => !argument.startsWith('--'))
const start = numberArgument(arguments_, '--start=', 0)
const count = numberArgument(arguments_, '--count=', canonicalAuthoringScenarios.length)
const selectedScenarios = scenarioFilter
  ? canonicalAuthoringScenarios.filter((scenario) => scenario.id === scenarioFilter)
  : canonicalAuthoringScenarios
const scenarios = selectedScenarios.slice(start, start + count)
if (scenarioFilter && selectedScenarios.length === 0) throw new Error(`Unknown canonical scenario ${scenarioFilter}`)

for (const scenario of scenarios) {
  const compiled = compileRoadNetwork(scenario.buildDocument(), scenario.compileOptions)
  if (!compiled.ok || !compiled.network) {
    throw new Error(`${scenario.id} failed compilation: ${compiled.diagnostics.map((item) => item.message).join('; ')}`)
  }
  for (const variant of variants.filter((candidate) => !variantFilter || candidate.id === variantFilter)) {
    const svg = renderRoadNetworkSvg(compiled.network, {
      ...variant.options,
      physicalTopology: compiled.physicalTopology,
    })
    const baseName = `${scenario.id}-${variant.id}`
    const rasterBackground = variant.id === 'base' ? MATERIAL_PREVIEW_BACKGROUND : '#f8fafc'
    writeFileSync(join(outputDir, `${baseName}.svg`), svg)
    if (svgOnly) continue
    mkdirSync(join(outputDir, 'png'), { recursive: true })
    await sharp(Buffer.from(svgWithBackground(svg, rasterBackground)))
      .resize({ width: 1800, height: 1100, fit: 'contain', background: rasterBackground })
      .flatten({ background: rasterBackground })
      .png()
      .toFile(join(outputDir, 'png', `${baseName}.png`))
  }
  if (!svgOnly && scenario.id === 'canonical-t088-rural-bus-bay-ditch') {
    const road = compiled.network.roads.find((candidate) => candidate.id === 't088-rural-road')!
    const corners = [
      stToWorld(road.referenceLine, 105, -14),
      stToWorld(road.referenceLine, 105, 7),
      stToWorld(road.referenceLine, 365, -14),
      stToWorld(road.referenceLine, 365, 7),
    ]
    const minX = Math.min(...corners.map((point) => point.x)) - 4
    const maxX = Math.max(...corners.map((point) => point.x)) + 4
    const minY = Math.min(...corners.map((point) => point.y)) - 4
    const maxY = Math.max(...corners.map((point) => point.y)) + 4
    const svg = renderRoadNetworkSvg(compiled.network, {
      preset: 'base', step: 0.25, padding: 0,
      physicalTopology: compiled.physicalTopology,
      viewBox: { minX, minY, width: maxX - minX, height: maxY - minY },
    })
    const baseName = `${scenario.id}-bay-detail`
    writeFileSync(join(outputDir, `${baseName}.svg`), svg)
    await sharp(Buffer.from(svgWithBackground(svg, MATERIAL_PREVIEW_BACKGROUND)))
      .resize({ width: 1800, height: 700, fit: 'contain', background: MATERIAL_PREVIEW_BACKGROUND })
      .flatten({ background: MATERIAL_PREVIEW_BACKGROUND })
      .png()
      .toFile(join(outputDir, 'png', `${baseName}.png`))
  }
}

function numberArgument(arguments_: string[], prefix: string, fallback: number): number {
  const raw = arguments_.find((argument) => argument.startsWith(prefix))?.slice(prefix.length)
  if (raw === undefined) return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 0) throw new Error(`Invalid ${prefix}${raw}`)
  return value
}

function svgWithBackground(svg: string, background: string): string {
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1]?.split(' ').map(Number)
  if (!viewBox || viewBox.length !== 4) return svg
  const [x, y, width, height] = viewBox
  return svg.replace(/<svg([^>]*)>/, `<svg$1><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${background}"/>`)
}
