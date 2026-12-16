import type { RoadCommand, RoadPreset, RoadTemplateLane } from '../../../index.ts'
import { replayCommandScript } from './replay-command-script.ts'

const roadId = 't028-bicycle-street'
const side = (name: string, laneSide: 'left' | 'right'): RoadTemplateLane[] => [
  {
    role: `${name}-bicycle-priority`, side: laneSide, order: 1, type: 'biking', width: 2.4,
    access: ['bicycle', 'car', 'emergency'], priorityParticipants: ['bicycle'],
    boundaryMarkings: [{ id: `${name}-center`, kind: 'broken', boundary: 'inner', width: 0.1 }],
  },
  {
    role: `${name}-curb-ramp`, side: laneSide, order: 2, type: 'border', width: 0.2,
    heights: [{ sOffset: 0, inner: 0, outer: 0.12 }], access: [],
    boundaryMarkings: [{ id: `${name}-curb-face`, kind: 'curb', boundary: 'outer', width: 0.14 }],
  },
  {
    role: `${name}-sidewalk`, side: laneSide, order: 3, type: 'sidewalk', width: 2.1,
    level: true, heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }], access: ['pedestrian'],
  },
]
const preset: RoadPreset = {
  id: 't028-bicycle-street-preset', name: 'Bicycle street with permitted local cars',
  family: 'modal-corridor',
  template: {
    id: 't028-bicycle-priority-profile', name: 'Bicycle street with permitted local cars',
    designLimits: { designSpeedKph: 30 },
    lanes: [...side('westbound', 'left'), ...side('eastbound', 'right')],
  },
}
export { preset as t028Preset }

export const t028Commands: readonly RoadCommand[] = [
  {
    type: 'draw', stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: 't028-alignment', start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: 't028-line', kind: 'line', length: 120 }],
      limits: preset.template.designLimits,
    },
  },
  { type: 'set-preset', strokeId: roadId, presetId: preset.id },
  ...[8, 11].map((s, index) => ({
    type: 'add-object' as const,
    object: {
      id: index === 0 ? 't028-bicycle-street-sign' : 't028-local-cars-permitted-sign',
      roadId, laneRole: 'westbound-sidewalk', anchor: 'inner' as const, inset: 0.4,
      containment: 'lane' as const, allowedLaneTypes: ['sidewalk' as const],
      kind: 'traffic-sign' as const, s, width: 0.5, height: 2.2,
    },
  })),
]

export function replayT028BicycleStreet() {
  return replayCommandScript(
    'canonical-t028-bicycle-street-car-access',
    'T028 Bicycle Street with car access',
    [preset],
    t028Commands,
  )
}
