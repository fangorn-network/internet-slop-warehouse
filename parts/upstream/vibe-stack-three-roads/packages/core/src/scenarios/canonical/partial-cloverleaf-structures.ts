import {
  addGradeSeparationIntent,
  addLaneObjectIntent,
} from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument, RoadStroke } from '../../authoring-document/document.ts'
import { findReferenceLineIntersections } from '../../geometry/reference-line-intersections.ts'
import { T076_LAYOUT } from './partial-cloverleaf-layout.ts'

const UPPER_ROADS = ['northbound-middle', 'southbound-middle'] as const
const LOWER_ROADS = ['eastbound-middle', 'westbound-middle'] as const

interface CrossingContact {
  upperRoadId: string
  lowerRoadId: string
  upperS: number
  lowerS: number
}

export function addT076Structures(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const crossings = crossingContacts(document)
  let next = document
  for (const crossing of crossings) {
    next = addGradeSeparationIntent(next, {
      id: `t076-${crossing.upperRoadId}-over-${crossing.lowerRoadId}`,
      upperRoad: { roadId: crossing.upperRoadId, s: crossing.upperS },
      lowerRoad: { roadId: crossing.lowerRoadId, s: crossing.lowerS },
      kind: 'bridge',
      deckThickness: T076_LAYOUT.deckThickness,
      minimumClearance: T076_LAYOUT.minimumClearance,
      deckExtent: { sStart: crossing.upperS - 8, sEnd: crossing.upperS + 8 },
    })
  }
  for (const upperRoadId of UPPER_ROADS) {
    const stations = crossings
      .filter((crossing) => crossing.upperRoadId === upperRoadId)
      .map((crossing) => crossing.upperS)
    next = addBridgeRails(next, upperRoadId, Math.min(...stations) - 8, Math.max(...stations) + 8)
  }
  return next
}

function crossingContacts(document: RoadAuthoringDocument): CrossingContact[] {
  const contacts: CrossingContact[] = []
  for (const upperRoadId of UPPER_ROADS) {
    for (const lowerRoadId of LOWER_ROADS) {
      const upper = requiredStroke(document, upperRoadId)
      const lower = requiredStroke(document, lowerRoadId)
      const intersections = findReferenceLineIntersections(
        { geometry: upper.geometry },
        { geometry: lower.geometry },
        { step: 0.5, tolerance: 1e-9 },
      )
      if (intersections.length !== 1) {
        throw new Error(`T076 ${upperRoadId}/${lowerRoadId} expected one crossing, got ${intersections.length}`)
      }
      contacts.push({
        upperRoadId,
        lowerRoadId,
        upperS: intersections[0].leftS,
        lowerS: intersections[0].rightS,
      })
    }
  }
  return contacts
}

function addBridgeRails(
  document: RoadAuthoringDocument,
  roadId: string,
  sStart: number,
  sEnd: number,
): RoadAuthoringDocument {
  let next = document
  for (const [edge, laneRole, anchor] of [
    ['median', 'left-shoulder', 'inner'],
    ['outside', 'right-shoulder', 'outer'],
  ] as const) {
    next = addLaneObjectIntent(next, {
      id: `t076-${roadId}-${edge}-rail`,
      kind: 'guard-rail',
      roadId,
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
  if (!stroke) throw new Error(`T076 structure references missing stroke ${roadId}`)
  return stroke
}
