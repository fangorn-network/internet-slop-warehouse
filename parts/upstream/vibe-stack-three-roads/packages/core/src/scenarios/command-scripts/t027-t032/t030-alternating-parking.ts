import type { RoadCommand, RoadPreset, RoadTemplateLane } from '../../../index.ts'
import { replayCommandScript } from './replay-command-script.ts'

const roadId = 't030-collector-street'
const side = (name: string, laneSide: 'left' | 'right', parkingWidth: number): RoadTemplateLane[] => [
  {
    role: `${name}-through`, side: laneSide, order: 1, type: 'driving', width: 3,
    access: ['car', 'bus', 'bicycle', 'emergency'],
    boundaryMarkings: [{ id: `${name}-center`, kind: 'broken', boundary: 'inner', width: 0.12 }],
  },
  { role: `${name}-parking`, side: laneSide, order: 2, type: 'parking', width: parkingWidth, access: ['car'] },
  {
    role: `${name}-sidewalk`, side: laneSide, order: 3, type: 'sidewalk', width: 2.2, level: true,
    access: ['pedestrian'], boundaryMarkings: [{ id: `${name}-curb`, kind: 'curb', boundary: 'inner', width: 0.14 }],
  },
]
const preset: RoadPreset = {
  id: 't030-alternating-parking-preset', name: 'Collector Street with alternating curb parking',
  family: 'urban-street',
  template: {
    id: 't030-left-parking-profile', name: 'Collector Street parking on left',
    designLimits: { designSpeedKph: 30, minimumTaperLength: 12 },
    lanes: [...side('left', 'left', 2.2), ...side('right', 'right', 0.2).map((lane) =>
      lane.role === 'right-parking' ? { ...lane, type: 'border' as const, access: [] } : lane)],
  },
}
export { preset as t030Preset }
const middleOverride = {
  id: 'middle-right-parking', sStart: 50, sEnd: 112, transitionLength: 14,
  laneChanges: [
    { operation: 'update' as const, role: 'left-parking', values: { type: 'border' as const, width: 0.2, access: [] } },
    { operation: 'update' as const, role: 'right-parking', values: { type: 'parking' as const, width: 2.2, access: ['car' as const] } },
  ],
}

export const t030Commands: readonly RoadCommand[] = [
  {
    type: 'draw', stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: 't030-alignment', start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: 't030-line', kind: 'line', length: 180 }], limits: preset.template.designLimits,
    },
  },
  { type: 'set-preset', strokeId: roadId, presetId: preset.id },
  { type: 'set-override', strokeId: roadId, override: middleOverride },
  ...[
    ['first-left', 'left-parking', 8, 6],
    ['middle-right', 'right-parking', 72, 5],
    ['final-left', 'left-parking', 136, 5],
  ].map(([id, laneRole, s, count]) => ({
    type: 'add-object' as const,
    object: {
      id: `t030-${id}-block`, roadId, laneRole: laneRole as string,
      anchor: 'center' as const, containment: 'lane' as const, allowedLaneTypes: ['parking' as const],
      kind: 'parking-space' as const, orientation: 'parallel' as const,
      s: s as number, length: 5.4, width: 2, repeat: { count: count as number, spacing: 7 },
    },
  })),
]

export function replayT030AlternatingParking() {
  return replayCommandScript(
    'canonical-t030-collector-street-alternating-parking',
    'T030 Collector Street with alternating parking',
    [preset],
    t030Commands,
  )
}
