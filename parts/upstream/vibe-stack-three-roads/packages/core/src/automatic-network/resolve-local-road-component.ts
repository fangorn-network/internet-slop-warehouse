import type { RoadAuthoringDocument, RoadStroke } from '../authoring-document/document.ts'
import {
  findReferenceLineIntersections,
  referenceLinePlanBounds,
  referenceLinePlanBoundsOverlap,
} from '../geometry/reference-line-intersections.ts'
import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'
import type { AutomaticNodeDiagnostic, ResolveAutomaticNetworkOptions } from './automatic-node-types.ts'
import { resolveAutomaticNetwork } from './resolve-automatic-network.ts'

export interface LocalRoadComponentResolution {
  document: RoadAuthoringDocument
  diagnostics: AutomaticNodeDiagnostic[]
  roadIds: string[]
}

/** Resolves one plain connected road component and reuses every unrelated component verbatim. */
export function resolveLocalRoadComponent(
  currentSource: RoadAuthoringDocument,
  previousSource: RoadAuthoringDocument,
  previousResolved: RoadAuthoringDocument,
  changedStrokeIds: readonly string[],
  options: ResolveAutomaticNetworkOptions,
  previousDiagnostics: readonly AutomaticNodeDiagnostic[],
): LocalRoadComponentResolution | undefined {
  if (changedStrokeIds.length === 0) return undefined
  const roadIds = connectedSourceRoadIds(currentSource, previousSource, changedStrokeIds, options.snapTolerance ?? 0.05)
  if (roadIds.size === 0 || roadIds.size >= currentSource.strokes.length) return undefined
  if (componentHasOwnedFeatures(currentSource, roadIds)) return undefined
  if (!hasExplicitDerivedLineage(previousSource, previousResolved)) return undefined

  const localSource = componentDocument(currentSource, roadIds)
  const local = resolveAutomaticNetwork(localSource, options)
  const belongsToComponent = (stroke: RoadStroke) => roadIds.has(stroke.id)
    || Boolean(stroke.derivedFromStrokeId && roadIds.has(stroke.derivedFromStrokeId))
  const removedResolvedRoadIds = new Set(previousResolved.strokes
    .filter(belongsToComponent)
    .map(({ id }) => id))
  const localRoadIds = new Set(local.document.strokes.map(({ id }) => id))
  const sourceOrder = new Map(currentSource.strokes.map(({ id }, index) => [id, index]))
  const strokes = [
    ...previousResolved.strokes.filter((stroke) => !belongsToComponent(stroke)),
    ...local.document.strokes,
  ].sort((left, right) => {
    const leftRoot = left.derivedFromStrokeId ?? left.id
    const rightRoot = right.derivedFromStrokeId ?? right.id
    return (sourceOrder.get(leftRoot) ?? Number.MAX_SAFE_INTEGER)
      - (sourceOrder.get(rightRoot) ?? Number.MAX_SAFE_INTEGER)
      || left.id.localeCompare(right.id)
  })
  const junctions = [
    ...previousResolved.junctions.filter((junction) =>
      !junction.ports.some(({ roadId }) => removedResolvedRoadIds.has(roadId))),
    ...local.document.junctions,
  ].sort((left, right) => left.id.localeCompare(right.id))
  const gradeSeparations = [
    ...(previousResolved.gradeSeparations ?? []).filter(({ upperRoad, lowerRoad }) =>
      !removedResolvedRoadIds.has(upperRoad.roadId) && !removedResolvedRoadIds.has(lowerRoad.roadId)),
    ...(local.document.gradeSeparations ?? []),
  ].sort((left, right) => left.id.localeCompare(right.id))
  const retainedDiagnostics = previousDiagnostics.filter(({ roadIds: diagnosticRoadIds }) =>
    diagnosticRoadIds.every((roadId) => !removedResolvedRoadIds.has(roadId) && !roadIds.has(roadId)))

  return {
    document: {
      ...previousResolved,
      templates: currentSource.templates,
      strokes,
      junctions,
      gradeSeparations,
      ordinaryNodeIntents: currentSource.ordinaryNodeIntents,
    },
    diagnostics: [...retainedDiagnostics, ...local.diagnostics],
    roadIds: [...new Set([...roadIds, ...localRoadIds])].sort(),
  }
}

function connectedSourceRoadIds(
  current: RoadAuthoringDocument,
  previous: RoadAuthoringDocument,
  changedStrokeIds: readonly string[],
  tolerance: number,
): Set<string> {
  const ids = new Set(changedStrokeIds)
  let changed = true
  while (changed) {
    changed = false
    for (const document of [current, previous]) {
      for (const stroke of document.strokes) {
        if (!ids.has(stroke.id)) continue
        for (const linkedId of [stroke.links?.predecessor?.roadId, stroke.links?.successor?.roadId]) {
          if (linkedId && !ids.has(linkedId)) {
            ids.add(linkedId)
            changed = true
          }
        }
        for (const candidate of document.strokes) {
          if (ids.has(candidate.id) || candidate.id === stroke.id) continue
          if (strokesInteract(stroke, candidate, tolerance)) {
            ids.add(candidate.id)
            changed = true
          }
        }
      }
      for (const junction of document.junctions) {
        if (!junction.ports.some(({ roadId }) => ids.has(roadId))) continue
        for (const { roadId } of junction.ports) {
          if (!ids.has(roadId)) {
            ids.add(roadId)
            changed = true
          }
        }
      }
      for (const separation of document.gradeSeparations ?? []) {
        const pair = [separation.upperRoad.roadId, separation.lowerRoad.roadId]
        if (!pair.some((roadId) => ids.has(roadId))) continue
        for (const roadId of pair) {
          if (!ids.has(roadId)) {
            ids.add(roadId)
            changed = true
          }
        }
      }
    }
  }
  return new Set([...ids].filter((id) => current.strokes.some((stroke) => stroke.id === id)))
}

function strokesInteract(left: RoadStroke, right: RoadStroke, tolerance: number): boolean {
  if (endpointsTouch(left, right, tolerance)) return true
  const leftReference = { geometry: left.geometry }
  const rightReference = { geometry: right.geometry }
  if (!referenceLinePlanBoundsOverlap(
    referenceLinePlanBounds(leftReference),
    referenceLinePlanBounds(rightReference),
  )) return false
  return findReferenceLineIntersections(leftReference, rightReference).length > 0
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

function componentDocument(document: RoadAuthoringDocument, roadIds: ReadonlySet<string>): RoadAuthoringDocument {
  const junctions = document.junctions.filter((junction) =>
    junction.ports.every(({ roadId }) => roadIds.has(roadId)))
  const junctionIds = new Set(junctions.map(({ id }) => id))
  return {
    ...document,
    strokes: document.strokes.filter(({ id }) => roadIds.has(id)),
    junctions,
    junctionGroups: document.junctionGroups?.filter(({ junctionIds: ids }) => ids.every((id) => junctionIds.has(id))),
    gradeSeparations: document.gradeSeparations?.filter(({ upperRoad, lowerRoad }) =>
      roadIds.has(upperRoad.roadId) && roadIds.has(lowerRoad.roadId)),
    ordinaryNodeIntents: document.ordinaryNodeIntents?.filter(({ contacts }) =>
      contacts.every(({ roadId }) => roadIds.has(roadId))),
    roadStructures: [],
    roadsideFeatures: [],
    roadSurfaceElevations: [],
    weavingSections: [],
    markings: [],
    objects: [],
    regulations: [],
    trafficManagementPlans: [],
    facilities: [],
    streetscape: document.streetscape ? { ...document.streetscape, tracks: [] } : undefined,
  }
}

function componentHasOwnedFeatures(document: RoadAuthoringDocument, roadIds: ReadonlySet<string>): boolean {
  const ownsRoad = ({ roadId }: { roadId: string }) => roadIds.has(roadId)
  if ((document.roadStructures ?? []).some(ownsRoad)
    || (document.roadsideFeatures ?? []).some(ownsRoad)
    || (document.roadSurfaceElevations ?? []).some(ownsRoad)
    || (document.weavingSections ?? []).some(ownsRoad)
    || (document.markings ?? []).some(ownsRoad)
    || (document.objects ?? []).some(ownsRoad)
    || (document.regulations ?? []).some(ownsRoad)
    || (document.streetscape?.tracks ?? []).some(ownsRoad)) return true
  return (document.facilities ?? []).some((facility) =>
    'strokeId' in facility ? roadIds.has(facility.strokeId) : document.junctions.some((junction) =>
      junction.id === facility.junctionId && junction.ports.some(({ roadId }) => roadIds.has(roadId))))
}

function hasExplicitDerivedLineage(
  source: RoadAuthoringDocument,
  resolved: RoadAuthoringDocument,
): boolean {
  const sourceIds = new Set(source.strokes.map(({ id }) => id))
  return resolved.strokes.every((stroke) => sourceIds.has(stroke.id) || Boolean(stroke.derivedFromStrokeId))
}
