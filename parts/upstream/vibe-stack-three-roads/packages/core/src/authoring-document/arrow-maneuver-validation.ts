import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'
import { normalizeAngle } from '../geometry/math.ts'
import type { ArrowDirection } from '../model.ts'
import type { RoadAuthoringDocument, RoadStroke, RoadTemplate, RoadTemplateLane } from './document.ts'
import { junctionPortId } from './junction-ports.ts'
import type { AuthoringDiagnostic } from './validation.ts'

export function validateArrowManeuverIntents(
  document: RoadAuthoringDocument,
  diagnostics: AuthoringDiagnostic[],
): void {
  const templates = new Map(document.templates.map((template) => [template.id, template]))
  const strokes = new Map(document.strokes.map((stroke) => [stroke.id, stroke]))
  for (const marking of document.markings ?? []) {
    if (marking.kind !== 'arrow' || marking.arrow.startsWith('merge-')) continue
    const movements = document.junctions.filter((junction) => junction.kind === 'common').flatMap((junction) => junction.maneuvers
      .filter((maneuver) => maneuver.fromRoadId === marking.roadId && maneuver.fromLaneRole === marking.laneRole)
      .map((maneuver) => ({ junction, maneuver })))
    if (movements.length === 0) continue
    const actual = new Set<'straight' | 'left' | 'right'>()
    for (const { junction, maneuver } of movements) {
      const sourcePort = junction.ports.find((port) => port.roadId === maneuver.fromRoadId
        && (!maneuver.fromPortId || junctionPortId(port) === maneuver.fromPortId))
      const targetPort = junction.ports.find((port) => port.roadId === maneuver.toRoadId
        && (!maneuver.toPortId || junctionPortId(port) === maneuver.toPortId))
      const sourceStroke = strokes.get(maneuver.fromRoadId)
      const targetStroke = strokes.get(maneuver.toRoadId)
      if (!sourcePort || !targetPort || !sourceStroke || !targetStroke) continue
      const sourceHeading = laneTravelHeading(sourceStroke, portStation(sourceStroke, sourcePort), maneuver.fromLaneRole, templates)
      const targetHeading = laneTravelHeading(targetStroke, portStation(targetStroke, targetPort), maneuver.toLaneRole, templates)
      if (sourceHeading === undefined || targetHeading === undefined) continue
      const delta = normalizeAngle(targetHeading - sourceHeading)
      actual.add(Math.abs(delta) < Math.PI / 4 ? 'straight' : delta > 0 ? 'left' : 'right')
    }
    const expected = arrowMovements(marking.arrow)
    if (!setsEqual(actual, expected)) {
      diagnostics.push({
        severity: 'error', code: 'arrow-maneuver-mismatch', sourceId: marking.id,
        message: `Arrow ${marking.id} encodes ${[...expected].join('+')} but lane ${marking.laneRole} permits ${[...actual].join('+')}`,
      })
    }
  }
}

function laneTravelHeading(
  stroke: RoadStroke,
  s: number,
  role: string,
  templates: Map<string, RoadTemplate>,
): number | undefined {
  const lane = laneAt(stroke, s, role, templates)
  if (!lane) return undefined
  const id = lane.side === 'left' ? lane.order : -lane.order
  const standardSign = id < 0 ? 1 : -1
  const sign = lane.direction === 'reversed' ? -standardSign : standardSign
  const heading = evaluateReferenceLine({ geometry: stroke.geometry }, s).heading
  return normalizeAngle(heading + (sign < 0 ? Math.PI : 0))
}

function laneAt(stroke: RoadStroke, s: number, role: string, templates: Map<string, RoadTemplate>): RoadTemplateLane | undefined {
  const span = [...stroke.templateSpans].sort((a, b) => a.s - b.s).filter((candidate) => candidate.s <= s + 1e-7).at(-1)
  return span ? templates.get(span.templateId)?.lanes.find((lane) => lane.role === role) : undefined
}

function portStation(stroke: RoadStroke, port: { contactPoint: 'start' | 'end'; s?: number }): number {
  return port.s ?? (port.contactPoint === 'start' ? 0 : referenceLineLength({ geometry: stroke.geometry }))
}

function arrowMovements(arrow: ArrowDirection): Set<'straight' | 'left' | 'right'> {
  if (arrow === 'straight-left-right') return new Set(['straight', 'left', 'right'])
  if (arrow === 'straight-left') return new Set(['straight', 'left'])
  if (arrow === 'straight-right') return new Set(['straight', 'right'])
  if (arrow === 'left-right') return new Set(['left', 'right'])
  return new Set([arrow as 'straight' | 'left' | 'right'])
}

function setsEqual<T>(left: Set<T>, right: Set<T>): boolean {
  return left.size === right.size && [...left].every((value) => right.has(value))
}
