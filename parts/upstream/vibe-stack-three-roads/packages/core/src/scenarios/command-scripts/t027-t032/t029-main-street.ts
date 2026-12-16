import type { RoadCommand, RoadPreset, RoadTemplateLane } from '../../../index.ts'
import { replayCommandScript } from './replay-command-script.ts'

const roadId = 't029-main-street'
const side = (prefix: string, laneSide: 'left' | 'right'): RoadTemplateLane[] => [
  {
    role: `${prefix}-tram`, side: laneSide, order: 1, type: 'tram', width: 3,
    access: ['tram'], boundaryMarkings: [{ id: `${prefix}-tram-outer`, kind: 'solid', boundary: 'outer', width: 0.12 }],
  },
  {
    role: `${prefix}-traffic`, side: laneSide, order: 2, type: 'driving', width: 3.2,
    access: ['car', 'bus', 'bicycle', 'emergency'],
    boundaryMarkings: [{ id: `${prefix}-parking-edge`, kind: 'broken', boundary: 'outer', width: 0.12 }],
  },
  { role: `${prefix}-parking`, side: laneSide, order: 3, type: 'parking', width: 2.2, access: ['car'] },
  {
    role: `${prefix}-curb`, side: laneSide, order: 4, type: 'border', width: 0.2,
    heights: [{ sOffset: 0, inner: 0, outer: 0.14 }], access: [],
    boundaryMarkings: [{ id: `${prefix}-curb-face`, kind: 'curb', boundary: 'outer', width: 0.15 }],
  },
  {
    role: `${prefix}-sidewalk`, side: laneSide, order: 5, type: 'sidewalk', width: 2.6,
    level: true, heights: [{ sOffset: 0, inner: 0.14, outer: 0.14 }], access: ['pedestrian'],
  },
]
const preset: RoadPreset = {
  id: 't029-main-street-preset', name: 'Dense Main Street with embedded tram and curb parking',
  family: 'urban-street',
  template: {
    id: 't029-dense-main-street-profile', name: 'Dense Main Street with embedded tram and curb parking',
    designLimits: { designSpeedKph: 50 }, lanes: [...side('westbound', 'left'), ...side('eastbound', 'right')],
  },
}
export { preset as t029Preset }

export const t029Commands: readonly RoadCommand[] = [
  {
    type: 'draw', stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: 't029-alignment', start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: 't029-line', kind: 'line', length: 160 }], limits: preset.template.designLimits,
    },
  },
  { type: 'set-preset', strokeId: roadId, presetId: preset.id },
  ...['westbound', 'eastbound'].map((sideName) => ({
    type: 'add-object' as const,
    object: {
      id: `t029-${sideName}-parking-row`, roadId, laneRole: `${sideName}-parking`,
      anchor: 'center' as const, containment: 'lane' as const, allowedLaneTypes: ['parking' as const],
      kind: 'parking-space' as const, orientation: 'parallel' as const,
      s: 12, length: 5.4, width: 2, repeat: { count: 19, spacing: 7 },
    },
  })),
]

export function replayT029MainStreet() {
  return replayCommandScript(
    'canonical-t029-main-street-tram-parking-sidewalks',
    'T029 Main Street with tram, parking, and sidewalks',
    [preset],
    t029Commands,
  )
}
