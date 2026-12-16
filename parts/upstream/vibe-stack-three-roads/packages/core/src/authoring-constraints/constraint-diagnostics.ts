import type { RoadAuthoringSession, RoadConstraint } from '../authoring-session/session-types.ts'
import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'

export interface PinnedConstraintDiagnostic {
  code: 'pinned-constraint-conflict' | 'unsupported-pinned-constraint'
  constraintId: string
  message: string
  severity: 'error'
}

/** Evaluates deterministic built-in pinned constraints against current authoring intent. */
export function evaluatePinnedConstraints(session: RoadAuthoringSession): PinnedConstraintDiagnostic[] {
  return session.constraints.flatMap((constraint) => {
    try {
      return evaluateConstraint(session, constraint)
    } catch (error) {
      return [{
        code: 'pinned-constraint-conflict' as const,
        constraintId: constraint.id,
        message: error instanceof Error ? error.message : String(error),
        severity: 'error' as const,
      }]
    }
  })
}

function evaluateConstraint(
  session: RoadAuthoringSession,
  constraint: RoadConstraint,
): PinnedConstraintDiagnostic[] {
  const parameters = constraint.parameters ?? {}
  if (constraint.kind === 'junction-kind') {
    const junction = session.document.junctions.find((candidate) => candidate.id === constraint.sourceIds[0])
    return junction?.kind === parameters.kind ? [] : [conflict(constraint, `Expected junction kind ${String(parameters.kind)}`)]
  }
  if (constraint.kind === 'junction-port') {
    const junction = session.document.junctions.find((candidate) => candidate.id === constraint.sourceIds[0])
    const roadId = stringParameter(parameters.roadId)
    const contactPoint = stringParameter(parameters.contactPoint)
    const present = junction?.ports.some((port) => port.roadId === roadId && port.contactPoint === contactPoint)
    return present ? [] : [conflict(constraint, `Expected ${roadId}:${contactPoint} junction port`)]
  }
  if (constraint.kind === 'junction-maneuver') {
    const junction = session.document.junctions.find((candidate) => candidate.id === constraint.sourceIds[0])
    const maneuverId = stringParameter(parameters.maneuverId)
    return junction?.maneuvers.some((maneuver) => maneuver.id === maneuverId)
      ? [] : [conflict(constraint, `Expected junction maneuver ${maneuverId}`)]
  }
  if (constraint.kind === 'junction-movement-mapping') {
    const junction = session.document.junctions.find((candidate) => candidate.id === constraint.sourceIds[0])
    if (!junction) return [conflict(constraint, 'Pinned junction is unavailable')]
    const fromRoadId = stringParameter(parameters.fromRoadId)
    const fromContactPoint = contactPointParameter(parameters.fromContactPoint)
    const fromLaneRole = stringParameter(parameters.fromLaneRole)
    const toRoadId = stringParameter(parameters.toRoadId)
    const toContactPoint = contactPointParameter(parameters.toContactPoint)
    const toLaneRole = stringParameter(parameters.toLaneRole)
    const present = junction.maneuvers.some((maneuver) => {
      const fromPort = maneuver.fromPortId
        ? junction.ports.find(({ id }) => id === maneuver.fromPortId)
        : junction.ports.find((port) => port.roadId === maneuver.fromRoadId)
      const toPort = maneuver.toPortId
        ? junction.ports.find(({ id }) => id === maneuver.toPortId)
        : junction.ports.find((port) => port.roadId === maneuver.toRoadId)
      return maneuver.fromRoadId === fromRoadId
        && fromPort?.contactPoint === fromContactPoint
        && maneuver.fromLaneRole === fromLaneRole
        && maneuver.toRoadId === toRoadId
        && toPort?.contactPoint === toContactPoint
        && maneuver.toLaneRole === toLaneRole
    })
    return present ? [] : [conflict(
      constraint,
      `Expected movement ${fromRoadId}:${fromLaneRole} to ${toRoadId}:${toLaneRole}`,
    )]
  }
  if (constraint.kind === 'road-endpoint-position') {
    const stroke = session.document.strokes.find((candidate) => candidate.id === constraint.sourceIds[0])
    const contactPoint = parameters.contactPoint === 'start' ? 'start' : 'end'
    const expectedX = numberParameter(parameters.x)
    const expectedY = numberParameter(parameters.y)
    const tolerance = parameters.tolerance === undefined ? 1e-4 : numberParameter(parameters.tolerance)
    if (!stroke) return [conflict(constraint, 'Pinned road is unavailable')]
    const referenceLine = { geometry: stroke.geometry }
    const station = contactPoint === 'start' ? 0 : referenceLineLength(referenceLine)
    const point = evaluateReferenceLine(referenceLine, station)
    return Math.hypot(point.x - expectedX, point.y - expectedY) <= tolerance
      ? [] : [conflict(constraint, `Road endpoint moved ${Math.hypot(point.x - expectedX, point.y - expectedY).toFixed(3)} m`)]
  }
  return [{
    code: 'unsupported-pinned-constraint',
    constraintId: constraint.id,
    message: `Pinned constraint kind ${constraint.kind} has no deterministic evaluator`,
    severity: 'error',
  }]
}

function conflict(constraint: RoadConstraint, message: string): PinnedConstraintDiagnostic {
  return { code: 'pinned-constraint-conflict', constraintId: constraint.id, message, severity: 'error' }
}

function stringParameter(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new Error('Pinned constraint string parameter is required')
  return value
}

function numberParameter(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Pinned constraint finite number parameter is required')
  return value
}

function contactPointParameter(value: unknown): 'start' | 'end' {
  if (value !== 'start' && value !== 'end') throw new Error('Pinned constraint contact point must be start or end')
  return value
}
