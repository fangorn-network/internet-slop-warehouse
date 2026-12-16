import type { RoadCommand, RoadPreset, RoadTemplateLane } from '../../../index.ts'
import { replayCommandScript } from './replay-command-script.ts'

const roadId = 't032-commercial-corridor'
const lanes: RoadTemplateLane[] = [
  {
    role: 'westbound-through', side: 'left', order: 1, type: 'driving', width: 3.2,
    access: ['car', 'bus', 'bicycle', 'emergency'],
    boundaryMarkings: [{ id: 't032-centerline', kind: 'broken', boundary: 'inner', width: 0.12 }],
  },
  { role: 'north-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.5, access: ['pedestrian'] },
  {
    role: 'eastbound-through', side: 'right', order: 1, type: 'driving', width: 3.2,
    access: ['car', 'bus', 'bicycle', 'emergency'],
    boundaryMarkings: [{ id: 't032-driving-edge', kind: 'solid', boundary: 'outer', width: 0.12, laneChange: 'none' }],
  },
  {
    role: 'curb-use-zone', side: 'right', order: 2, type: 'parking', width: 2.1, access: ['car', 'emergency'],
    boundaryMarkings: [{ id: 't032-cycle-edge', kind: 'solid', boundary: 'outer', width: 0.15, laneChange: 'none' }],
  },
  { role: 'eastbound-cycle-lane', side: 'right', order: 3, type: 'biking', width: 1.8, access: ['bicycle'] },
  { role: 'south-sidewalk', side: 'right', order: 4, type: 'sidewalk', width: 2.5, access: ['pedestrian'] },
]
const preset: RoadPreset = {
  id: 't032-commercial-preset', name: 'Commercial street with parking-protected cycle lane',
  family: 'modal-corridor',
  template: { id: 't032-commercial-street', name: 'Commercial street with parking-protected cycle lane', lanes },
}
export { preset as t032Preset }
const loadingOverride = {
  id: 'loading-bay', sStart: 45, sEnd: 90, transitionLength: 12,
  laneChanges: [
    {
      operation: 'update' as const, role: 'eastbound-through',
      values: { boundaryMarkings: [{ id: 't032-bay-driving-edge', kind: 'broken' as const, boundary: 'outer' as const, width: 0.12, laneChange: 'both' as const }] },
    },
    { operation: 'update' as const, role: 'curb-use-zone', values: { type: 'stop' as const, width: 2.6 } },
  ],
}

export const t032Commands: readonly RoadCommand[] = [
  {
    type: 'draw', stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: 't032-alignment', start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: 't032-line', kind: 'line', length: 150 }],
    },
  },
  { type: 'set-preset', strokeId: roadId, presetId: preset.id },
  { type: 'set-override', strokeId: roadId, override: loadingOverride },
  {
    type: 'add-object', object: {
      id: 't032-loading-zone-surface', roadId, laneRole: 'curb-use-zone', anchor: 'center',
      containment: 'lane', allowedLaneTypes: ['stop'], kind: 'custom', s: 73.5, length: 24, width: 2.3,
    },
  },
  ...[10, 112].map((s, index) => ({
    type: 'add-object' as const,
    object: {
      id: `t032-parking-${index === 0 ? 'before' : 'after'}-loading-bay`, roadId,
      laneRole: 'curb-use-zone', anchor: 'center' as const, containment: 'lane' as const,
      allowedLaneTypes: ['parking' as const], kind: 'parking-space' as const,
      orientation: 'parallel' as const, s, length: 5.4, width: 2,
      repeat: { count: 5, spacing: 6.2 },
    },
  })),
  {
    type: 'add-object', object: {
      id: 't032-loading-zone-sign', roadId, laneRole: 'south-sidewalk', anchor: 'inner', inset: 0.35,
      containment: 'lane', allowedLaneTypes: ['sidewalk'], kind: 'traffic-sign', s: 59, width: 0.35, length: 0.35,
    },
  },
]

export function replayT032LoadingBay() {
  return replayCommandScript(
    'canonical-t032-commercial-loading-bay',
    'T032 commercial street loading bay interrupting the cycle edge',
    [preset],
    t032Commands,
  )
}
