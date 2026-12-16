import type {
  GradeSeparationIntent,
  RoadAuthoringDocument,
  RoadStructureIntent,
  RoadStroke,
} from '../authoring-document/document.ts'
import { auditPlanCrossings, type PlanCrossingAuditEntry } from '../authoring-document/plan-crossing-audit.ts'
import { compileRoadStroke } from '../compiler/compile-road.ts'
import { laneSurfaceCrossSectionExtrema } from '../lanes/lane-surface-extrema.ts'
import type { Road } from '../model.ts'
import { fitAutomaticBridgeClearance } from './fit-automatic-bridge-clearance.ts'

const SURFACE_SEPARATION_TOLERANCE = 1e-5
const STRUCTURELESS_MIN_PAVEMENT_GAP = 0.5
const FREE_SURFACE_THICKNESS = 0.01
const FREE_DECK_EXTENT_LENGTH = 1

/**
 * Covers plan crossings whose complete pavement envelopes are vertically
 * disjoint. This must run before automatic crossing splits so grade-separated
 * roads remain independent authored strokes instead of becoming a junction.
 */
export function inferAutomaticGradeSeparations(
  document: RoadAuthoringDocument,
): RoadAuthoringDocument {
  if (hasNoVerticalSeparationIntent(document)) return document
  const fittedDocument = fitAutomaticBridgeClearance(document)
  const missingCrossings = auditPlanCrossings(fittedDocument).crossings
    .filter((crossing) => crossing.classification === 'missing')
  if (missingCrossings.length === 0) return fittedDocument

  const templates = new Map(fittedDocument.templates.map((template) => [template.id, template]))
  const crossingRoadIds = new Set(missingCrossings.flatMap((crossing) => [
    crossing.leftRoadId,
    crossing.rightRoadId,
  ]))
  const roads = new Map<string, Road>()
  for (const stroke of fittedDocument.strokes.filter(({ id }) => crossingRoadIds.has(id))) {
    const road = compileSurfaceRoad(stroke, templates)
    if (road) roads.set(stroke.id, road)
  }

  const inferred = missingCrossings.flatMap((crossing) => {
    const intent = inferredIntent(fittedDocument, roads, crossing)
    return intent ? [intent] : []
  })
  if (inferred.length === 0) return fittedDocument

  return {
    ...fittedDocument,
    gradeSeparations: [
      ...(fittedDocument.gradeSeparations ?? []).map((intent) => structuredClone(intent)),
      ...inferred,
    ],
  }
}

function hasNoVerticalSeparationIntent(
  document: RoadAuthoringDocument,
): boolean {
  if ((document.roadStructures ?? []).some(({ kind }) => kind === 'bridge')) {
    return false
  }
  const elevations = document.strokes.map((stroke) =>
    constantProfileElevation(stroke.elevation))
  return elevations.every((elevation) => elevation !== undefined)
    && new Set(elevations).size <= 1
}

function constantProfileElevation(
  records: RoadStroke['elevation'],
): number | undefined {
  if (!records || records.length === 0) return 0
  const elevation = records[0]!.a
  return records.every(({ a, b, c, d }) =>
    a === elevation && b === 0 && c === 0 && d === 0)
    ? elevation
    : undefined
}

function compileSurfaceRoad(
  stroke: RoadStroke,
  templates: Map<string, RoadAuthoringDocument['templates'][number]>,
): Road | undefined {
  try {
    return compileRoadStroke(stroke, templates).road
  } catch {
    // Automatic inference is best-effort. The normal authoring validation path
    // remains responsible for malformed strokes and missing templates.
    return undefined
  }
}

function inferredIntent(
  document: RoadAuthoringDocument,
  roads: Map<string, Road>,
  crossing: PlanCrossingAuditEntry,
): GradeSeparationIntent | undefined {
  const leftRoad = roads.get(crossing.leftRoadId)
  const rightRoad = roads.get(crossing.rightRoadId)
  if (!leftRoad || !rightRoad) return undefined
  const leftSurface = laneSurfaceCrossSectionExtrema(leftRoad, crossing.leftS)
  const rightSurface = laneSurfaceCrossSectionExtrema(rightRoad, crossing.rightS)
  const leftAboveGap = leftSurface.minimumZ - rightSurface.maximumZ
  const rightAboveGap = rightSurface.minimumZ - leftSurface.maximumZ

  const upperIsLeft = leftAboveGap > SURFACE_SEPARATION_TOLERANCE
    ? true
    : rightAboveGap > SURFACE_SEPARATION_TOLERANCE
      ? false
      : undefined
  if (upperIsLeft === undefined) return undefined

  const upperRoad = upperIsLeft ? leftRoad : rightRoad
  const lowerRoad = upperIsLeft ? rightRoad : leftRoad
  const upperS = upperIsLeft ? crossing.leftS : crossing.rightS
  const lowerS = upperIsLeft ? crossing.rightS : crossing.leftS
  const pavementGap = upperIsLeft ? leftAboveGap : rightAboveGap
  const structure = coveringBridge(document.roadStructures ?? [], upperRoad.id, upperS)
  if (!structure && pavementGap < STRUCTURELESS_MIN_PAVEMENT_GAP) return undefined
  const deckThickness = structure?.structuralThickness
    ?? Math.min(FREE_SURFACE_THICKNESS, pavementGap / 2)

  // A structure whose underside reaches the lower pavement is not a valid
  // grade separation even when the two authored road surfaces themselves differ.
  if (pavementGap + 1e-7 < deckThickness) return undefined

  return {
    id: automaticGradeSeparationId(upperRoad.id, lowerRoad.id, upperS, lowerS),
    structureId: structure?.id,
    upperRoad: { roadId: upperRoad.id, s: upperS },
    lowerRoad: { roadId: lowerRoad.id, s: lowerS },
    kind: structure?.kind ?? 'bridge',
    deckThickness,
    minimumClearance: 0,
    deckExtent: structure
      ? { sStart: structure.sStart, sEnd: structure.sEnd }
      : centeredExtent(upperRoad.length, upperS),
  }
}

function coveringBridge(
  structures: RoadStructureIntent[],
  roadId: string,
  station: number,
): RoadStructureIntent | undefined {
  return structures
    .filter((structure) => structure.kind === 'bridge'
      && structure.roadId === roadId
      && structure.sStart <= station + SURFACE_SEPARATION_TOLERANCE
      && structure.sEnd >= station - SURFACE_SEPARATION_TOLERANCE)
    .sort((left, right) => left.id.localeCompare(right.id))[0]
}

function centeredExtent(roadLength: number, station: number): { sStart: number; sEnd: number } {
  const length = Math.min(FREE_DECK_EXTENT_LENGTH, roadLength)
  const sStart = Math.max(0, Math.min(roadLength - length, station - length / 2))
  return { sStart, sEnd: sStart + length }
}

function automaticGradeSeparationId(
  upperRoadId: string,
  lowerRoadId: string,
  upperS: number,
  lowerS: number,
): string {
  return `auto-grade-separation|${upperRoadId}|over|${lowerRoadId}|${stationToken(upperS)}|${stationToken(lowerS)}`
}

function stationToken(station: number): string {
  return String(Math.round(station * 1e6))
}
