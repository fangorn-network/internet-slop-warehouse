import type { JunctionTrafficStream, RoadNetwork } from '../model.ts'
import type { JunctionIntent, RoadAuthoringDocument, RoadTemplate } from '../authoring-document/document.ts'
import { junctionPortId } from '../authoring-document/junction-ports.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { laneContactGeometry } from '../lanes/lane-contact.ts'
import { laneSectionEndS, laneWidthAt } from '../lanes/lane-geometry.ts'
import { defaultConflictEnvelopeWidth } from '../topology/traffic-occupancy.ts'
import { laneIdForStrokeRoleAtStation } from './compile-road.ts'

const DEFAULT_CONFLICT_WINDOW = 15

export function compileTrafficStreams(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  junction: JunctionIntent,
  templates: Map<string, RoadTemplate>,
): JunctionTrafficStream[] {
  return (junction.trafficStreams ?? []).map((stream) => {
    const port = junction.ports.find((candidate) =>
      candidate.roadId === stream.roadId && junctionPortId(candidate) === stream.portId)
    const stroke = document.strokes.find((candidate) => candidate.id === stream.roadId)
    const road = network.roads.find((candidate) => candidate.id === stream.roadId)
    if (!port || !stroke || !road) {
      throw new Error(`Junction ${junction.id} stream ${stream.id} has an unresolved road or port`)
    }
    const s = port.s ?? (port.contactPoint === 'start' ? 0 : referenceLineLength({ geometry: stroke.geometry }))
    const laneId = laneIdForStrokeRoleAtStation(stroke, s, stream.laneRole, templates)
    const section = [...road.laneSections].sort((left, right) => left.s - right.s)
      .filter((candidate) => candidate.s <= s + 1e-7).at(-1)
    const lane = section?.lanes.find((candidate) => candidate.id === laneId)
    if (laneId === undefined || !section || !lane || lane.id === 0) {
      throw new Error(`Junction ${junction.id} stream ${stream.id} cannot resolve lane role ${stream.laneRole}`)
    }
    const sectionEnd = laneSectionEndS(road, section)
    const window = stream.conflictWindow ?? DEFAULT_CONFLICT_WINDOW
    const sStart = Math.max(section.s, s - window)
    const sEnd = Math.min(sectionEnd, s + window)
    if (sEnd - sStart <= 1e-6) {
      throw new Error(`Junction ${junction.id} stream ${stream.id} has an empty conflict window`)
    }
    const availableWidth = laneWidthAt(lane, s - section.s)
    const conflictEnvelopeWidth = Math.min(
      availableWidth,
      stream.conflictEnvelopeWidth ?? defaultConflictEnvelopeWidth(lane.type),
    )
    return {
      id: stream.id,
      roadId: stream.roadId,
      portId: stream.portId,
      movement: stream.movement,
      contactGroupId: stream.contactGroupId,
      laneId,
      s,
      sStart,
      sEnd,
      travelHeading: laneContactGeometry(road, section, lane, s).heading,
      conflictEnvelopeWidth,
    }
  })
}
