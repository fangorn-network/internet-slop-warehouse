import { referenceLineLength, type RoadStroke } from '@three-roads/core'
import type {
  RoadEditorContinuationEndpointAnchor,
  RoadEditorEndpointAnchor,
  RoadEditorRampEndpointAnchor,
} from './road-endpoint-snap-anchor-types.ts'
import {
  isDividedMotorwaySection,
  roadEditorReferenceFrameAt,
  roadEditorSectionAnchorGeometry,
  type RoadEditorSectionAnchorGeometry,
} from './road-section-anchor-geometry.ts'
import type { RoadEditorBridgeState, RoadEditorPoint } from './types.ts'

export function endpointAnchorsForStroke(
  state: RoadEditorBridgeState,
  stroke: RoadStroke,
): RoadEditorEndpointAnchor[] {
  const sourceLength = referenceLineLength({ geometry: stroke.geometry })
  return ([
    { station: 0, contactPoint: 'start' },
    { station: sourceLength, contactPoint: 'end' },
  ] as const).flatMap(({ station, contactPoint }) => {
    const { point: referencePoint, heading } = roadEditorReferenceFrameAt(stroke, station)
    const geometry = roadEditorSectionAnchorGeometry(state, stroke, station)
    const continuation: RoadEditorContinuationEndpointAnchor = {
      kind: 'continuation',
      sourceId: stroke.id,
      station,
      contactPoint,
      displayPoint: referencePoint,
      referencePoint,
      lateralOffset: 0,
      heading,
      captureLateralRange: geometry?.lateralRange ?? { minimum: 0, maximum: 0 },
    }
    if (!geometry || !isDividedMotorwaySection(state, stroke.id, geometry)) return [continuation]
    return [
      continuation,
      rampAnchor(stroke.id, station, geometry, contactPoint, referencePoint, heading, 'left'),
      rampAnchor(stroke.id, station, geometry, contactPoint, referencePoint, heading, 'right'),
    ]
  })
}

function rampAnchor(
  sourceId: string,
  station: number,
  geometry: RoadEditorSectionAnchorGeometry,
  contactPoint: 'start' | 'end',
  referencePoint: RoadEditorPoint,
  heading: number,
  side: RoadEditorRampEndpointAnchor['side'],
): RoadEditorRampEndpointAnchor {
  const trafficRange = geometry.trafficRanges[side]!
  const lateralOffset = (trafficRange.minimum + trafficRange.maximum) * 0.5
  return {
    kind: 'ramp',
    sourceId,
    station,
    contactPoint,
    displayPoint: geometry.pointAtOffset(lateralOffset),
    referencePoint,
    lateralOffset,
    heading,
    captureLateralRange: side === 'left'
      ? { minimum: 0, maximum: geometry.lateralRange.maximum }
      : { minimum: geometry.lateralRange.minimum, maximum: 0 },
    side,
    carriageway: side === 'left' ? 'opposite' : 'forward',
  }
}
