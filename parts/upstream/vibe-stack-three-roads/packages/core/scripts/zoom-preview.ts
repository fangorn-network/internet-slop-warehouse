// Renders a single scenario at high resolution for close visual inspection:
//   bun scripts/zoom-preview.ts <scenario-id> <output.png> [width]
import sharp from 'sharp'
import { visualGermanRoadScenarios } from '../src/scenarios/german-road-scenarios.ts'
import type { SvgRenderPreset } from '../src/svg/svg-render-presets.ts'
import { renderRoadNetworkSvg } from '../src/svg/svg-renderer.ts'

const [id, out, width, preset] = [
  process.argv[2],
  process.argv[3],
  Number(process.argv[4] ?? 1200),
  process.argv[5] as SvgRenderPreset | undefined,
]
const scenario = visualGermanRoadScenarios.find((candidate) => candidate.id === id)
if (!scenario) {
  throw new Error(`unknown scenario ${id}; available:\n${visualGermanRoadScenarios.map((candidate) => candidate.id).join('\n')}`)
}
const svg = renderRoadNetworkSvg(scenario.build(), { step: 1, padding: 4, preset })
await sharp(Buffer.from(svg)).flatten({ background: '#f8fafc' }).resize({ width }).png().toFile(out)
console.log('rendered', out)
