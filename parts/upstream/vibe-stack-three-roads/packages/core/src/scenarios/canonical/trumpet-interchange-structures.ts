import {
  addGradeSeparationIntent,
  addLaneObjectIntent,
} from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument, RoadStroke } from '../../authoring-document/document.ts'
import { findReferenceLineIntersections } from '../../geometry/reference-line-intersections.ts'
import { T075_LAYOUT } from './trumpet-interchange-layout.ts'

interface CrossingSpec {
  id: string
  upperRoadId: string
  lowerRoadId: string
  halfDeckLength: number
}

const CROSSINGS: CrossingSpec[] = [
  crossing('east-flyover-over-eastbound', 'east-to-north-direct', 'eastbound-middle'),
  crossing('east-flyover-over-westbound', 'east-to-north-direct', 'westbound-middle'),
  crossing('loop-over-eastbound', 'south-to-east-loop', 'eastbound-out', 6),
  crossing('loop-over-westbound', 'south-to-east-loop', 'westbound-middle', 6),
  crossing('east-flyover-over-loop', 'east-to-north-direct', 'south-to-east-loop'),
]

export function addT075Structures(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const spec of CROSSINGS) {
    const upper = requiredStroke(next, spec.upperRoadId)
    const lower = requiredStroke(next, spec.lowerRoadId)
    const intersections = findReferenceLineIntersections(
      { geometry: upper.geometry },
      { geometry: lower.geometry },
      { step: 0.5, tolerance: 1e-9 },
    )
    if (intersections.length !== 1) {
      throw new Error(`T075 structure ${spec.id} expected one plan crossing, got ${intersections.length}`)
    }
    const [{ leftS: upperS, rightS: lowerS }] = intersections
    const sStart = upperS - spec.halfDeckLength
    const sEnd = upperS + spec.halfDeckLength
    next = addGradeSeparationIntent(next, {
      id: `t075-${spec.id}`,
      upperRoad: { roadId: upper.id, s: upperS },
      lowerRoad: { roadId: lower.id, s: lowerS },
      kind: 'bridge',
      deckThickness: T075_LAYOUT.deckThickness,
      minimumClearance: T075_LAYOUT.minimumClearance,
      deckExtent: { sStart, sEnd },
    })
    next = addBridgeRails(next, spec, sStart, sEnd)
  }
  return next
}

function addBridgeRails(
  document: RoadAuthoringDocument,
  spec: CrossingSpec,
  sStart: number,
  sEnd: number,
): RoadAuthoringDocument {
  let next = document
  for (const [edge, laneRole, anchor] of [
    ['inner', 'ramp', 'inner'],
    ['outer', 'right-shoulder', 'outer'],
  ] as const) {
    next = addLaneObjectIntent(next, {
      id: `t075-${spec.id}-${edge}-rail`,
      kind: 'guard-rail',
      roadId: spec.upperRoadId,
      laneRole,
      anchor,
      s: (sStart + sEnd) * 0.5,
      length: sEnd - sStart,
      width: 0.25,
      height: 1.1,
    })
  }
  return next
}

function requiredStroke(document: RoadAuthoringDocument, roadId: string): RoadStroke {
  const stroke = document.strokes.find((candidate) => candidate.id === roadId)
  if (!stroke) throw new Error(`T075 structure references missing stroke ${roadId}`)
  return stroke
}

function crossing(
  id: string,
  upperRoadId: string,
  lowerRoadId: string,
  halfDeckLength = 8,
): CrossingSpec {
  return { id, upperRoadId, lowerRoadId, halfDeckLength }
}
