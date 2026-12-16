import type { RoadAuthoringDocument } from "../authoring-document/document.ts"
import type {
  RoadConstraint,
  RoadDependency,
  RoadOverride,
  RoadSessionSnapshot,
  RoadSourceKind,
  RoadSourceRef,
} from "./session-types.ts"

interface IndexedSource extends RoadSourceRef {
  value: unknown
}

export function indexSources(
  snapshot: Pick<
    RoadSessionSnapshot,
    "document" | "constraints" | "overrides" | "designAlignments" | "verticalProfiles" | "bankingProfiles" | "stationOperations" | "facilities"
  >
): IndexedSource[] {
  const { document } = snapshot
  return [
    ...document.templates.map((value) => source("template", value)),
    ...document.strokes.map((value) => source("stroke", value)),
    ...document.junctions.map((value) => source("junction", value)),
    ...(document.junctionGroups ?? []).map((value) =>
      source("junction-group", value)
    ),
    ...(document.gradeSeparations ?? []).map((value) =>
      source("grade-separation", value)
    ),
    ...(document.roadStructures ?? []).map((value) =>
      source("road-structure", value)
    ),
    ...(document.roadsideFeatures ?? []).map((value) =>
      source("roadside-feature", value)
    ),
    ...(document.weavingSections ?? []).map((value) =>
      source("weaving-section", value)
    ),
    ...(document.markings ?? []).map((value) => source("marking", value)),
    ...(document.objects ?? []).map((value) => source("object", value)),
    ...(document.regulations ?? []).map((value) => source("regulation", value)),
    ...(document.trafficManagementPlans ?? []).map((value) =>
      source("traffic-management-plan", value)
    ),
    ...(document.ordinaryNodeIntents ?? []).map((value) =>
      source("ordinary-node-intent", value)
    ),
    ...(document.streetscape ? [source("streetscape", document.streetscape)] : []),
    ...snapshot.constraints.map((value) => source("constraint", value)),
    ...snapshot.overrides.map((value) => source("override", value)),
    ...snapshot.designAlignments.map((value) => source("alignment", value)),
    ...snapshot.verticalProfiles.map((value) => source("vertical-profile", value)),
    ...snapshot.bankingProfiles.map((value) => source("banking-profile", value)),
    ...snapshot.stationOperations.map((value) => source("station-operation", value)),
    ...snapshot.facilities.map((value) => source("facility", value)),
  ]
}

export function buildDependencies(
  document: RoadAuthoringDocument,
  constraints: readonly RoadConstraint[],
  overrides: readonly RoadOverride[],
  designAlignments: RoadSessionSnapshot["designAlignments"],
  verticalProfiles: RoadSessionSnapshot["verticalProfiles"],
  bankingProfiles: RoadSessionSnapshot["bankingProfiles"],
  stationOperations: RoadSessionSnapshot["stationOperations"],
  facilities: RoadSessionSnapshot["facilities"],
): RoadDependency[] {
  const sources = indexSources({
    document,
    constraints,
    overrides,
    designAlignments,
    verticalProfiles,
    bankingProfiles,
    stationOperations,
    facilities,
  })
  const ids = new Set(sources.map(({ id }) => id))
  return sources
    .map(({ id, kind, value }) => ({
      sourceId: id,
      sourceKind: kind,
      dependsOnSourceIds: collectReferences(value, ids, id),
    }))
    .sort((left, right) => left.sourceId.localeCompare(right.sourceId))
}

export function affectedSourceIds(
  changedIds: Iterable<string>,
  dependencies: readonly RoadDependency[]
): string[] {
  const affected = new Set(changedIds)
  const ownerKinds = new Set<RoadSourceKind>([
    'alignment', 'vertical-profile', 'banking-profile', 'constraint', 'grade-separation', 'junction', 'junction-group',
    'marking', 'object', 'override', 'regulation', 'road-structure', 'roadside-feature',
    'traffic-management-plan', 'weaving-section',
    'ordinary-node-intent',
    'station-operation',
    'facility',
    'streetscape',
  ])
  let changed = true
  while (changed) {
    changed = false
    for (const dependency of dependencies) {
      if (affected.has(dependency.sourceId)) {
        if (ownerKinds.has(dependency.sourceKind)) {
          for (const sourceId of dependency.dependsOnSourceIds) {
            if (affected.has(sourceId)) continue
            affected.add(sourceId)
            changed = true
          }
        }
      } else if (dependency.dependsOnSourceIds.some((id) => affected.has(id))) {
        affected.add(dependency.sourceId)
        changed = true
      }
    }
  }
  return [...affected].sort()
}

/**
 * Invalidates direct artifact owners without walking through the connected
 * road graph. Features dirty their road/junction owner and templates dirty
 * direct consumers. Physical junction incidence is resolved by the incremental
 * compiler without feeding back into every other approach road.
 */
export function directlyAffectedSourceIds(
  changedIds: Iterable<string>,
  dependencies: readonly RoadDependency[]
): string[] {
  const changed = new Set(changedIds)
  const affected = new Set(changed)
  const changedKinds = new Set(
    dependencies
      .filter(({ sourceId }) => changed.has(sourceId))
      .map(({ sourceKind }) => sourceKind)
  )

  for (const dependency of dependencies) {
    if (changed.has(dependency.sourceId)) {
      if (directOwnerKind(dependency.sourceKind)) {
        for (const sourceId of dependency.dependsOnSourceIds) {
          affected.add(sourceId)
        }
      }
      continue
    }
    if (
      changedKinds.has("template") &&
      dependency.dependsOnSourceIds.some((sourceId) => changed.has(sourceId))
    ) {
      affected.add(dependency.sourceId)
    }
  }

  return [...affected].sort()
}

function directOwnerKind(kind: RoadSourceKind): boolean {
  return kind !== "stroke" && kind !== "junction" && kind !== "template"
}

function source(kind: RoadSourceKind, value: { id: string }): IndexedSource {
  return { kind, id: value.id, value }
}

function collectReferences(
  value: unknown,
  sourceIds: ReadonlySet<string>,
  ownId: string
): string[] {
  const references = new Set<string>()
  visit(value, undefined, references, sourceIds)
  references.delete(ownId)
  return [...references].sort()
}

function visit(
  value: unknown,
  key: string | undefined,
  references: Set<string>,
  sourceIds: ReadonlySet<string>
): void {
  if (typeof value === "string") {
    if (
      key &&
      (key.endsWith("Id") || key.endsWith("Ids") || key === "sourceIds") &&
      sourceIds.has(value)
    ) {
      references.add(value)
    }
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) visit(item, key, references, sourceIds)
    return
  }
  if (!value || typeof value !== "object") return
  for (const [childKey, child] of Object.entries(value))
    visit(child, childKey, references, sourceIds)
}
