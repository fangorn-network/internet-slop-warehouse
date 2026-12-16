import type { RoadTemplate, RoadTemplateLane } from '../authoring-document/document.ts'
import type {
  UrbanCrossSectionBand,
  UrbanCrossSectionBandKind,
} from './urban-cross-section-recipe.ts'

/** Converts a reusable template into editable bands without discarding lane semantics. */
export function urbanCrossSectionBandsFromTemplate(
  template: RoadTemplate,
): UrbanCrossSectionBand[] {
  return template.lanes.map((lane) => ({
    id: lane.role,
    role: lane.role,
    kind: bandKindForTemplateLane(lane),
    side: lane.side,
    order: lane.order,
    width: lane.width,
    direction: authoringDirection(lane),
    laneType: lane.type,
    ...(lane.surface !== undefined ? { surface: lane.surface } : {}),
    ...(lane.verticalEdges !== undefined ? { verticalEdges: lane.verticalEdges } : {}),
    ...(lane.level !== undefined ? { level: lane.level } : {}),
    ...(lane.heights !== undefined ? { heights: structuredClone(lane.heights) } : {}),
    ...(lane.access !== undefined ? { access: structuredClone(lane.access) } : {}),
    ...(lane.priorityParticipants !== undefined
      ? { priorityParticipants: structuredClone(lane.priorityParticipants) }
      : {}),
    ...(lane.boundaryMarkings !== undefined
      ? { boundaryMarkings: structuredClone(lane.boundaryMarkings) }
      : {}),
  }))
}

export function bandKindForTemplateLane(lane: RoadTemplateLane): UrbanCrossSectionBandKind {
  if (lane.type === 'rail') return 'rail'
  if (lane.type === 'driving' || lane.type === 'entry' || lane.type === 'exit'
    || lane.type === 'on-ramp' || lane.type === 'off-ramp') return 'car'
  if (lane.type === 'biking') return 'bicycle'
  if (lane.type === 'tram') return 'tram'
  if (lane.type === 'bus') return 'bus'
  if (lane.type === 'parking') return 'parking'
  if (lane.type === 'shoulder') return 'shoulder'
  if (lane.type === 'shared') return 'shared'
  if (lane.type === 'sidewalk') return lane.surface === 'platform' ? 'platform' : 'sidewalk'
  if (lane.type === 'border') return lane.surface === 'grass' ? 'green' : 'border'
  if (lane.type === 'median') return lane.verticalEdges ? 'separator' : 'median'
  if (lane.type === 'stop') {
    return lane.surface === 'platform' && lane.access?.includes('pedestrian') ? 'platform' : 'bus'
  }
  if (lane.type === 'restricted' && lane.access?.length) return 'shared'
  if (lane.surface === 'platform') return 'platform'
  if (lane.surface === 'grass') return 'green'
  if (lane.type === 'restricted' || lane.type === 'none' || lane.type === 'center') return 'separator'
  return lane.type
}

function authoringDirection(lane: RoadTemplateLane): UrbanCrossSectionBand['direction'] {
  if (lane.direction === 'both') return 'both'
  if (lane.direction === undefined
    && (lane.type === 'border' || lane.type === 'sidewalk' || lane.type === 'median')) return 'both'
  const standard = lane.side === 'right' ? 'forward' : 'opposite'
  if (lane.direction !== 'reversed') return standard
  return lane.side === 'right' ? 'opposite' : 'forward'
}
