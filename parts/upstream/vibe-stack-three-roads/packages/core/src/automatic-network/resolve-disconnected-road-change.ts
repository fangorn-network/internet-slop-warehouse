import type { RoadAuthoringDocument, RoadStroke } from '../authoring-document/document.ts'
import {
  findReferenceLineIntersections,
  referenceLinePlanBounds,
  referenceLinePlanBoundsOverlap,
} from '../geometry/reference-line-intersections.ts'
import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'
import type { ResolveAutomaticNetworkOptions } from './automatic-node-types.ts'

/**
 * Reuses derived topology when changed strokes are isolated in both source revisions.
 * This is intentionally conservative: any contact, crossing, or topology ownership
 * falls back to the complete resolver.
 */
export function resolveDisconnectedRoadChange(
  currentSource: RoadAuthoringDocument,
  previousSource: RoadAuthoringDocument,
  previousResolved: RoadAuthoringDocument,
  changedStrokeIds: readonly string[],
  options: ResolveAutomaticNetworkOptions,
): RoadAuthoringDocument | undefined {
  const changed = new Set(changedStrokeIds)
  if (changed.size === 0) return undefined
  const currentStrokes = currentSource.strokes.filter(({ id }) => changed.has(id))
  if (currentStrokes.length !== changed.size) return undefined
  if (topologyOwnsAny(previousResolved, changed) || topologyOwnsAny(currentSource, changed)) return undefined
  if (!strokesAreIsolated(currentSource.strokes, changed, options.snapTolerance ?? 0.05)) return undefined

  const previousChangedIds = new Set(previousSource.strokes
    .filter(({ id }) => changed.has(id))
    .map(({ id }) => id))
  if (previousChangedIds.size > 0
    && !strokesAreIsolated(previousSource.strokes, previousChangedIds, options.snapTolerance ?? 0.05)) {
    return undefined
  }

  const replacements = new Map(currentStrokes.map((stroke) => [stroke.id, stroke]))
  const priorIds = new Set(previousResolved.strokes.map(({ id }) => id))
  const strokes = previousResolved.strokes
    .map((stroke) => replacements.get(stroke.id) ?? stroke)
    .filter((stroke) => !changed.has(stroke.id) || replacements.has(stroke.id))
  for (const stroke of currentSource.strokes) {
    if (changed.has(stroke.id) && !priorIds.has(stroke.id)) strokes.push(stroke)
  }

  return {
    ...currentSource,
    strokes,
    junctions: previousResolved.junctions,
    gradeSeparations: previousResolved.gradeSeparations,
  }
}

function strokesAreIsolated(
  strokes: readonly RoadStroke[],
  changedIds: ReadonlySet<string>,
  snapTolerance: number,
): boolean {
  const changed = strokes.filter(({ id }) => changedIds.has(id))
  const unchanged = strokes.filter(({ id }) => !changedIds.has(id))
  for (const stroke of changed) {
    if (stroke.links?.predecessor || stroke.links?.successor) return false
    for (const other of unchanged) {
      if (endpointsTouch(stroke, other, snapTolerance)) return false
      if (!referenceLinePlanBoundsOverlap(
        referenceLinePlanBounds({ geometry: stroke.geometry }),
        referenceLinePlanBounds({ geometry: other.geometry }),
      )) continue
      if (findReferenceLineIntersections(
        { geometry: stroke.geometry },
        { geometry: other.geometry },
      ).length > 0) return false
    }
  }
  for (let left = 0; left < changed.length; left++) {
    for (let right = left + 1; right < changed.length; right++) {
      if (endpointsTouch(changed[left]!, changed[right]!, snapTolerance)) return false
      if (!referenceLinePlanBoundsOverlap(
        referenceLinePlanBounds({ geometry: changed[left]!.geometry }),
        referenceLinePlanBounds({ geometry: changed[right]!.geometry }),
      )) continue
      if (findReferenceLineIntersections(
        { geometry: changed[left]!.geometry },
        { geometry: changed[right]!.geometry },
      ).length > 0) return false
    }
  }
  return true
}

function endpointsTouch(left: RoadStroke, right: RoadStroke, tolerance: number): boolean {
  const leftEndpoints = strokeEndpoints(left)
  const rightEndpoints = strokeEndpoints(right)
  return leftEndpoints.some((first) => rightEndpoints.some((second) =>
    Math.hypot(first.x - second.x, first.y - second.y) <= tolerance))
}

function strokeEndpoints(stroke: RoadStroke): Array<{ x: number; y: number }> {
  const referenceLine = { geometry: stroke.geometry }
  return [
    evaluateReferenceLine(referenceLine, 0),
    evaluateReferenceLine(referenceLine, referenceLineLength(referenceLine)),
  ]
}

function topologyOwnsAny(document: RoadAuthoringDocument, roadIds: ReadonlySet<string>): boolean {
  return document.junctions.some((junction) => junction.ports.some(({ roadId }) => roadIds.has(roadId)))
    || (document.gradeSeparations ?? []).some(({ upperRoad, lowerRoad }) =>
      roadIds.has(upperRoad.roadId) || roadIds.has(lowerRoad.roadId))
}
