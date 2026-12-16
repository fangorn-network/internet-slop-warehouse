import type { RoadNetwork } from '../model.ts'
import { normalizeAngle } from '../geometry/math.ts'
import { evaluateRoadReference } from '../geometry/reference-line.ts'
import type { JunctionIntent } from '../authoring-document/document.ts'

export type ManeuverTurn = 'right' | 'through' | 'left' | 'u-turn'

export interface CompiledManeuverGeometry {
  maneuverId: string
  incomingHeading: number
  outgoingHeading: number
  turnAngle: number
  turn: ManeuverTurn
}

export function compileManeuverGeometries(
  network: RoadNetwork,
  source: JunctionIntent,
  maneuverRoadIds: Record<string, string[]>,
): Map<string, CompiledManeuverGeometry> {
  const geometries = new Map<string, CompiledManeuverGeometry>()
  for (const maneuver of source.maneuvers) {
    const roadIds = maneuverRoadIds[`${source.id}:${maneuver.id}`] ?? []
    const connector = roadIds
      .map((roadId) => network.roads.find((road) => road.id === roadId))
      .find((road) => road?.kind === 'connector')
    if (!connector) continue
    const incoming = evaluateRoadReference(connector, 0)
    const outgoing = evaluateRoadReference(connector, connector.length)
    const turnAngle = normalizeAngle(outgoing.heading - incoming.heading)
    const returnsToSourceApproach = maneuver.fromRoadId === maneuver.toRoadId
      && (maneuver.fromPortId ?? '') === (maneuver.toPortId ?? '')
    geometries.set(maneuver.id, {
      maneuverId: maneuver.id,
      incomingHeading: normalizeAngle(incoming.heading),
      outgoingHeading: normalizeAngle(outgoing.heading),
      turnAngle,
      turn: classifyManeuverTurn(turnAngle, returnsToSourceApproach),
    })
  }
  return geometries
}

export function classifyManeuverTurn(turnAngle: number, returnsToSourceApproach = true): ManeuverTurn {
  const normalized = normalizeAngle(turnAngle)
  const throughLimit = Math.PI / 4
  const uTurnLimit = Math.PI * 3 / 4
  if (Math.abs(normalized) <= throughLimit) return 'through'
  if (returnsToSourceApproach && Math.abs(normalized) >= uTurnLimit) return 'u-turn'
  return normalized > 0 ? 'left' : 'right'
}
