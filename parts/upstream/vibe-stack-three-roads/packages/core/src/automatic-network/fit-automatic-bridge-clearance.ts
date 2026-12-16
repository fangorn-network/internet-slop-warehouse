import type { RoadAuthoringDocument, RoadStructureIntent, RoadStroke } from '../authoring-document/document.ts'
import { compileRoadStroke } from '../compiler/compile-road.ts'
import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'
import { laneSurfaceCrossSectionExtrema } from '../lanes/lane-surface-extrema.ts'
import type { Road } from '../model.ts'
import { auditPlanCrossings } from '../authoring-document/plan-crossing-audit.ts'

const EPSILON = 1e-7
const MAX_NEAR_CLEARANCE_LIFT = 0.5

/**
 * Lifts a free-standing, full-span bridge by a small amount when road crown or
 * raised curb surfaces are the only reason its deck clips a crossing. The
 * source document remains untouched; automatic topology owns this fitted copy.
 */
export function fitAutomaticBridgeClearance(
  document: RoadAuthoringDocument,
): RoadAuthoringDocument {
  const crossings = auditPlanCrossings(document).crossings
    .filter(({ classification }) => classification === 'missing')
  if (crossings.length === 0 || !document.roadStructures?.length) return document

  const templates = new Map(document.templates.map((template) => [template.id, template]))
  const roads = new Map(document.strokes.flatMap((stroke) => {
    try {
      return [[stroke.id, compileRoadStroke(stroke, templates).road] as const]
    } catch {
      return []
    }
  }))
  const lifts = new Map<string, number>()

  for (const crossing of crossings) {
    const left = roads.get(crossing.leftRoadId)
    const right = roads.get(crossing.rightRoadId)
    if (!left || !right) continue
    const leftSurface = laneSurfaceCrossSectionExtrema(left, crossing.leftS)
    const rightSurface = laneSurfaceCrossSectionExtrema(right, crossing.rightS)
    const upper = leftSurface.minimumZ > rightSurface.maximumZ + EPSILON
      ? { road: left, station: crossing.leftS, gap: leftSurface.minimumZ - rightSurface.maximumZ }
      : rightSurface.minimumZ > leftSurface.maximumZ + EPSILON
        ? { road: right, station: crossing.rightS, gap: rightSurface.minimumZ - leftSurface.maximumZ }
        : undefined
    if (!upper) continue
    const structure = coveringFullSpanBridge(
      document.roadStructures,
      upper.road,
      upper.station,
    )
    if (!structure || hasOwnedEndpoint(document, upper.road.id)) continue
    const lift = structure.structuralThickness - upper.gap
    if (lift <= EPSILON || lift > MAX_NEAR_CLEARANCE_LIFT + EPSILON) continue
    lifts.set(upper.road.id, Math.max(lifts.get(upper.road.id) ?? 0, lift + EPSILON))
  }

  if (lifts.size === 0) return document
  return {
    ...document,
    strokes: document.strokes.map((stroke) => {
      const lift = lifts.get(stroke.id)
      return lift === undefined ? stroke : liftStroke(stroke, lift)
    }),
  }
}

function coveringFullSpanBridge(
  structures: RoadStructureIntent[],
  road: Road,
  station: number,
): RoadStructureIntent | undefined {
  return structures.find((structure) => structure.kind === 'bridge'
    && structure.roadId === road.id
    && structure.sStart <= EPSILON
    && structure.sEnd >= road.length - EPSILON
    && structure.sStart <= station + EPSILON
    && structure.sEnd >= station - EPSILON)
}

function hasOwnedEndpoint(document: RoadAuthoringDocument, roadId: string): boolean {
  const stroke = document.strokes.find(({ id }) => id === roadId)
  if (!stroke) return true
  if (stroke.links?.predecessor || stroke.links?.successor) return true
  if (document.junctions.some((junction) => junction.ports.some((port) => port.roadId === roadId))) {
    return true
  }
  const endpoints = strokeEndpoints(stroke)
  return document.strokes.some((candidate) => candidate.id !== roadId
    && endpoints.some((endpoint) => strokeEndpoints(candidate).some((other) =>
      Math.hypot(endpoint.x - other.x, endpoint.y - other.y) <= 0.05)))
}

function strokeEndpoints(stroke: RoadStroke) {
  const length = referenceLineLength({ geometry: stroke.geometry })
  return [
    evaluateReferenceLine({ geometry: stroke.geometry }, 0),
    evaluateReferenceLine({ geometry: stroke.geometry }, length),
  ]
}

function liftStroke(stroke: RoadStroke, lift: number): RoadStroke {
  return {
    ...stroke,
    elevation: stroke.elevation?.length
      ? stroke.elevation.map((record) => ({ ...record, a: record.a + lift }))
      : [{ s: 0, a: lift, b: 0, c: 0, d: 0 }],
  }
}
