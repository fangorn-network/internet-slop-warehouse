import type { RoadCommand, RoadPreset, RoadTemplateLane } from '../../../index.ts'
import { replayCommandScript } from './replay-command-script.ts'

const roadId = 't031-residential-street'
const side = (name: string, laneSide: 'left' | 'right'): RoadTemplateLane[] => [
  {
    role: `${name}-through`, side: laneSide, order: 1, type: 'driving', width: 3.1,
    access: ['car', 'bus', 'bicycle', 'emergency'],
    boundaryMarkings: [{ id: `${name}-centerline`, kind: 'broken', boundary: 'inner', width: 0.12 }],
  },
  { role: `${name}-parking-edge`, side: laneSide, order: 2, type: 'parking', width: 1.8, access: ['car'] },
  {
    role: `${name}-curb-ramp`, side: laneSide, order: 3, type: 'border', width: 0.2,
    heights: [{ sOffset: 0, inner: 0, outer: 0.12 }], access: [],
    boundaryMarkings: [{ id: `${name}-curb`, kind: 'curb', boundary: 'outer', width: 0.15, laneChange: 'none' }],
  },
  {
    role: `${name}-curb-extension`, side: laneSide, order: 4, type: 'sidewalk', width: 0.1,
    level: true, heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }], access: ['pedestrian'],
  },
  {
    role: `${name}-sidewalk`, side: laneSide, order: 5, type: 'sidewalk', width: 2.2,
    level: true, heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }], access: ['pedestrian'],
  },
]
const preset: RoadPreset = {
  id: 't031-curb-extension-preset', name: 'Residential street with curbside parking',
  family: 'urban-street',
  template: {
    id: 't031-standard-residential-edge', name: 'Residential street with curbside parking',
    lanes: [...side('north', 'left'), ...side('south', 'right')],
  },
}
export { preset as t031Preset }
const buildoutOverride = {
  id: 'crossing-buildout', sStart: 42, sEnd: 68, transitionLength: 10,
  laneChanges: ['north', 'south'].flatMap((name) => [
    { operation: 'update' as const, role: `${name}-through`, values: { width: 2.8 } },
    { operation: 'update' as const, role: `${name}-parking-edge`, values: { width: 0.2 } },
    { operation: 'update' as const, role: `${name}-curb-extension`, values: { width: 1.8 } },
  ]),
}

export const t031Commands: readonly RoadCommand[] = [
  {
    type: 'draw', stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: 't031-alignment', start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: 't031-line', kind: 'line', length: 120 }],
    },
  },
  { type: 'set-preset', strokeId: roadId, presetId: preset.id },
  { type: 'set-override', strokeId: roadId, override: buildoutOverride },
  {
    type: 'add-marking', marking: {
      id: 't031-curb-extension-zebra', roadId,
      laneRoles: ['north-through', 'south-through'], kind: 'zebra', sStart: 56, sEnd: 60,
    },
  },
  ...[
    ['north-before', 'north-parking-edge', 12], ['north-after', 'north-parking-edge', 87],
    ['south-before', 'south-parking-edge', 12], ['south-after', 'south-parking-edge', 87],
  ].map(([id, laneRole, s]) => ({
    type: 'add-object' as const,
    object: {
      id: `t031-${id}-parking`, roadId, laneRole: laneRole as string,
      anchor: 'center' as const, containment: 'lane' as const, allowedLaneTypes: ['parking' as const],
      kind: 'parking-space' as const, orientation: 'parallel' as const,
      s: s as number, length: 5.4, width: 1.7, repeat: { count: 4, spacing: 6.2 },
    },
  })),
]

export function replayT031CurbExtensions() {
  return replayCommandScript(
    'canonical-t031-residential-curb-extensions',
    'T031 residential street with curb extensions',
    [preset],
    t031Commands,
  )
}
