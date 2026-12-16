import type { LaneObjectIntent, RoadCommand, RoadPreset } from '../../../index.ts'
import { replayCommandScript } from './replay-command-script.ts'

const roadId = 't027-shared-space'
const bollardPassage: LaneObjectIntent['passableBy'] = ['pedestrian', 'bicycle', 'emergency']

const preset: RoadPreset = {
  id: 't027-shared-space-preset',
  name: 'Lane-less level shared surface',
  family: 'shared-space',
  template: {
    id: 't027-level-shared-surface',
    name: 'Lane-less level shared surface',
    designLimits: { designSpeedKph: 7 },
    lanes: [{
      role: 'shared-surface', side: 'right', order: 1, type: 'shared',
      width: 7, direction: 'both', level: true,
      access: ['pedestrian', 'bicycle', 'car', 'emergency'],
    }],
  },
}

export const t027Commands: readonly RoadCommand[] = [
  {
    type: 'draw',
    stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: 't027-alignment', start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: 't027-line', kind: 'line', length: 95 }],
      limits: preset.template.designLimits,
    },
  },
  { type: 'set-preset', strokeId: roadId, presetId: preset.id },
  ...[
    ['t027-planter-left', 'planter', 22, 'inner', 1.1, 1.8, 1.1, 0.65],
    ['t027-planter-right', 'planter', 48, 'outer', 1.1, 1.8, 1.1, 0.65],
    ['t027-bollard-left', 'bollard', 12, 'inner', 0.45, undefined, 0.16, 0.9],
    ['t027-bollard-right', 'bollard', 72, 'outer', 0.45, undefined, 0.16, 0.9],
  ].map(([id, kind, s, anchor, inset, length, width, height]) => ({
    type: 'add-object' as const,
    object: {
      id: id as string, roadId, laneRole: 'shared-surface',
      anchor: anchor as 'inner' | 'outer', inset: inset as number,
      containment: 'lane' as const, allowedLaneTypes: ['shared' as const],
      kind: kind as 'planter' | 'bollard', s: s as number,
      length: length as number | undefined, width: width as number, height: height as number,
      ...(kind === 'bollard'
        ? { passableBy: bollardPassage }
        : {}),
    },
  })),
]

export function replayT027SharedSpace() {
  return replayCommandScript(
    'canonical-t027-traffic-calmed-area',
    'T027 Traffic-Calmed Area shared space',
    [preset],
    t027Commands,
  )
}
export { preset as t027Preset }
