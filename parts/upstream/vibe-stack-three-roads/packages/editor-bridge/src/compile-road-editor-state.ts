import {
  acknowledgeRoadAuthoringCompilation,
  compileRoadStructures,
  compileAuthoringRegion,
  directlyAffectedSourceIds,
  type RoadAuthoringSession,
} from '@three-roads/core'
import {
  buildRoadStreetscapePlan,
  motorwayInfrastructureOverrides,
} from '@three-roads/dressing'
import { buildRoadInfrastructureModel, buildRoadSurfaceModel, meshRoadSurfaceChunks } from '@three-roads/mesher'
import type { RoadEditorBridgeState } from './types.ts'
import type { RoadEditorCompilationPatch } from './types.ts'
import {
  RoadEditorCompilationError,
  type RoadEditorCompilationDiagnostic,
} from './road-editor-compilation-error.ts'
import { roadEditorCompilationFailureKind } from './road-editor-diagnostic-policy.ts'

export function compileRoadEditorState(
  previous: RoadEditorBridgeState,
  session: RoadAuthoringSession,
): RoadEditorBridgeState {
  const patch = compileRoadEditorPatch(previous.compilation, session, {
    previousInfrastructure: previous.infrastructure,
  })
  return {
    session: patch.session,
    compilation: patch.compilation,
    chunks: mergeRoadEditorChunks(
      previous.chunks,
      patch.chunks,
      patch.dirtyOwnerIds,
      patch.compilation.network,
    ),
    infrastructure: patch.infrastructure,
    streetscape: patch.streetscape ?? previous.streetscape,
  }
}

export interface RoadEditorPatchBuildOptions {
  previousInfrastructure?: RoadEditorBridgeState['infrastructure']
}

export function compileRoadEditorPatch(
  previousCompilation: RoadEditorBridgeState['compilation'],
  session: RoadAuthoringSession,
  buildOptions: RoadEditorPatchBuildOptions = {},
): RoadEditorCompilationPatch {
  const profileStart = performance.now()
  let profilePrevious = profileStart
  const profile = (stage: string): void => {
    if (session.document.id !== 'connected-edit-grid' || !previousCompilation) return
    const now = performance.now()
    console.info(`[road-editor-stage] ${stage} ${Math.round(now - profilePrevious)}`)
    profilePrevious = now
  }
  const structurePatch = compileStructureOnlyPatch(previousCompilation, session)
  if (structurePatch) return structurePatch
  const geometryOnly = changesOnlyGeometry(session)
  const compilationSourceIds = previousCompilation && geometryOnly
    ? directlyAffectedSourceIds(
      directlyChangedSourceIds(session),
      session.dependencies,
    )
    : session.lastChangeSet.dirtySourceIds
  const exact = compileAuthoringRegion(session, compilationSourceIds, {
    mode: 'exact',
    previousCompilation,
    validationProfile: 'interactive',
    dependencyClosure: !geometryOnly,
  })
  profile('core')
  if (exact.constraintDiagnostics.length > 0) {
    throw new RoadEditorCompilationError(exact.constraintDiagnostics.map((diagnostic) => {
      const sourceIds = session.constraints.find(({ id }) => id === diagnostic.constraintId)?.sourceIds ?? []
      return editorCompilationDiagnostic(diagnostic, sourceIds, [], session)
    }))
  }
  if (!exact.compilation?.network || !exact.compilation.physicalTopology) {
    const diagnostics = exact.compilation?.diagnostics ?? []
    const message = diagnostics.map((item) => item.message).join('; ')
    if (message && roadEditorCompilationFailureKind(diagnostics) === "constraint") {
      throw new RoadEditorCompilationError(diagnostics.map((diagnostic) => {
        const ownership = diagnosticOwnership(diagnostic, exact, session)
        return editorCompilationDiagnostic(
          diagnostic,
          ownership.sourceIds,
          ownership.technicalIds,
          session,
        )
      }))
    }
    if (message) {
      const codes = [...new Set(diagnostics.map(({ code }) => code))].sort().join(", ")
      throw new Error(`Road compiler rejected generated editor output [${codes}]: ${message}`)
    }
    throw new Error('Road compilation did not produce physical topology')
  }
  const structureChangeIds = changedRoadStructureIds(session)
  const structureOnly = structureChangeIds.length > 0 && changesOnlyRoadStructures(session)
  const renderOwnerIds = previousCompilation
    ? structureOnly
      ? []
      : exact.renderChunkIds.map((chunkId) => chunkId.slice(chunkId.indexOf(':') + 1))
    : undefined
  const surface = buildRoadSurfaceModel(
    exact.compilation.network,
    exact.compilation.physicalTopology,
    {
      maxSegmentLength: 8,
      maxChordError: 0.12,
      maxProfileError: 0.05,
      junctionTessellationStep: 4,
      renderOwnerIds,
    },
  )
  profile('surface')
  const chunks = meshRoadSurfaceChunks(surface)
  profile('mesh')
  const infrastructure = buildRoadInfrastructureModel(
    exact.compilation.network,
    exact.compilation.physicalTopology,
    motorwayInfrastructureOverrides(session.document, exact.compilation.network),
    renderOwnerIds && buildOptions.previousInfrastructure
      ? {
          ownerIds: renderOwnerIds,
          previousModel: buildOptions.previousInfrastructure,
        }
      : undefined,
  )
  profile('infrastructure')
  const streetscape = changesOnlyRoadStructures(session)
    ? undefined
    : buildRoadStreetscapePlan(exact.compilation.network, session.document)
  profile('streetscape')
  return {
    session: acknowledgeRoadAuthoringCompilation(session),
    compilation: exact.compilation,
    chunks,
    dirtyOwnerIds: structureOnly
      ? structureChangeIds
      : renderOwnerIds ?? allRenderOwnerIds(exact.compilation.network),
    infrastructure,
    streetscape,
  }
}

function directlyChangedSourceIds(session: RoadAuthoringSession): string[] {
  const changes = session.lastChangeSet
  return [...new Set([
    ...changes.added.map(({ id }) => id),
    ...changes.updated.map(({ id }) => id),
    ...changes.deleted.map(({ id }) => id),
  ])].sort()
}

function changesOnlyGeometry(session: RoadAuthoringSession): boolean {
  const changes = session.lastChangeSet
  const sources = [...changes.added, ...changes.updated, ...changes.deleted]
  return sources.length > 0 && sources.every(({ kind }) =>
    kind === 'stroke'
      || kind === 'junction'
      || kind === 'alignment'
      || kind === 'vertical-profile'
      || kind === 'banking-profile')
}

function compileStructureOnlyPatch(
  previousCompilation: RoadEditorBridgeState['compilation'],
  session: RoadAuthoringSession,
): RoadEditorCompilationPatch | undefined {
  const structureChangeIds = changedRoadStructureIds(session)
  if (!previousCompilation?.network
    || !previousCompilation.physicalTopology
    || structureChangeIds.length === 0
    || !changesOnlyRoadStructures(session)) return undefined

  const compiled = compileRoadStructures(
    previousCompilation.network,
    (session.document.roadStructures ?? []).map((structure) => {
      const road = previousCompilation.network!.roads.find(({ id }) => id === structure.roadId)
      if (!road) return structure
      return {
        ...structure,
        sStart: Math.max(0, Math.min(road.length, structure.sStart)),
        sEnd: Math.max(0, Math.min(road.length, structure.sEnd)),
      }
    }),
  )
  if (compiled.diagnostics.length > 0) {
    throw new RoadEditorCompilationError(compiled.diagnostics.map((diagnostic) =>
      editorCompilationDiagnostic(
        diagnostic,
        diagnostic.sourceId ? [diagnostic.sourceId] : structureChangeIds,
        [],
        session,
      )))
  }
  const network = { ...previousCompilation.network, roadStructures: compiled.roadStructures }
  const physicalTopology = {
    ...previousCompilation.physicalTopology,
    roadStructures: structuredClone(compiled.roadStructures),
  }
  const roadStructures = Object.fromEntries(compiled.roadStructures.map(({ id }) => [id, id]))
  const compilation = {
    ...previousCompilation,
    network,
    physicalTopology,
    sourceMap: { ...previousCompilation.sourceMap, roadStructures },
    diagnostics: previousCompilation.diagnostics.filter(({ code }) =>
      !code.startsWith('road-structure-')),
  }
  return {
    session: acknowledgeRoadAuthoringCompilation(session),
    compilation,
    chunks: [],
    dirtyOwnerIds: structureChangeIds,
    infrastructure: buildRoadInfrastructureModel(
      network,
      physicalTopology,
      motorwayInfrastructureOverrides(session.document, network),
    ),
    streetscape: undefined,
  }
}

function changesOnlyRoadStructures(session: RoadAuthoringSession): boolean {
  const changes = session.lastChangeSet
  const sources = [...changes.added, ...changes.updated, ...changes.deleted]
  return sources.length > 0 && sources.every(({ kind }) => kind === 'road-structure')
}

function changedRoadStructureIds(session: RoadAuthoringSession): string[] {
  const changes = session.lastChangeSet
  return [...changes.added, ...changes.updated, ...changes.deleted]
    .filter(({ kind }) => kind === 'road-structure')
    .map(({ id }) => id)
}

interface CompilationDiagnosticLike {
  severity: 'error' | 'warning'
  code: string
  message: string
  sourceId?: string
  roadId?: string
  junctionId?: string
}

interface DiagnosticOwnership {
  sourceIds: string[]
  technicalIds: string[]
}

function diagnosticOwnership(
  diagnostic: CompilationDiagnosticLike,
  exact: ReturnType<typeof compileAuthoringRegion>,
  session: RoadAuthoringSession,
): DiagnosticOwnership {
  const mentionedIds = [diagnostic.sourceId, diagnostic.roadId, diagnostic.junctionId]
    .filter((id): id is string => Boolean(id))
  const sourceMap = exact.compilation?.sourceMap
  const facility = session.facilities.find((candidate) => {
    const generatedIds = sourceMap?.facilities[candidate.id] ?? []
    return mentionedIds.includes(candidate.id)
      || generatedIds.some((id) => mentionedIds.includes(id) || diagnostic.message.includes(id))
  })
  if (facility) {
    return {
      sourceIds: [facility.id],
      technicalIds: sourceMap?.facilities[facility.id] ?? [],
    }
  }

  const stationOperation = session.stationOperations.find((candidate) =>
    mentionedIds.some((id) => id === candidate.id || id.startsWith(`${candidate.id}|`))
      || diagnostic.message.includes(`${candidate.id}|`)
  )
  if (stationOperation) {
    return {
      sourceIds: [stationOperation.id],
      technicalIds: mentionedIds.filter((id) => id !== stationOperation.id),
    }
  }

  const structure = (session.document.roadStructures ?? []).find((candidate) =>
    mentionedIds.includes(candidate.id) || diagnostic.message.includes(candidate.id)
  )
  if (structure) return { sourceIds: [structure.id], technicalIds: [] }

  if (diagnostic.sourceId) {
    return { sourceIds: [diagnostic.sourceId], technicalIds: [] }
  }
  if (!sourceMap) {
    return { sourceIds: exact.affectedSourceIds, technicalIds: [] }
  }
  const matches = new Set<string>()
  for (const compiledId of mentionedIds) {
    for (const [sourceId, roadId] of Object.entries(sourceMap.roads)) {
      if (roadId === compiledId) matches.add(sourceId)
    }
    for (const [sourceId, junctionId] of Object.entries(sourceMap.junctions)) {
      if (junctionId === compiledId) matches.add(sourceId)
    }
    for (const [sourceKey, roadIds] of Object.entries(sourceMap.maneuvers)) {
      if (roadIds.includes(compiledId)) matches.add(sourceKey.split(":")[0]!)
    }
  }
  return {
    sourceIds: matches.size > 0 ? [...matches].sort() : exact.affectedSourceIds,
    technicalIds: [],
  }
}

function editorCompilationDiagnostic(
  diagnostic: Pick<CompilationDiagnosticLike, 'severity' | 'code' | 'message'>,
  sourceIds: readonly string[],
  technicalIds: readonly string[],
  session: RoadAuthoringSession,
): RoadEditorCompilationDiagnostic {
  const range = sourceRange(session, sourceIds) ?? stationRangeFromMessage(diagnostic.message)
  const allowedValues = allowedValuesFromMessage(diagnostic.message)
  return {
    severity: diagnostic.severity,
    code: diagnostic.code,
    message: diagnostic.message,
    sourceIds,
    ...(technicalIds.length > 0 ? { technicalIds } : {}),
    ...(range ? { affectedRange: range } : {}),
    ...(allowedValues ? { allowedValues } : {}),
  }
}

function sourceRange(
  session: RoadAuthoringSession,
  sourceIds: readonly string[],
): { start: number; end: number } | undefined {
  for (const sourceId of sourceIds) {
    const facility = session.facilities.find(({ id }) => id === sourceId)
    if (facility && 'sStart' in facility) {
      return { start: facility.sStart, end: facility.sEnd }
    }
    const operation = session.stationOperations.find(({ id }) => id === sourceId)
    if (operation) return { start: operation.sStart, end: operation.sEnd }
    const structure = (session.document.roadStructures ?? []).find(({ id }) => id === sourceId)
    if (structure) return { start: structure.sStart, end: structure.sEnd }
  }
  return undefined
}

function stationRangeFromMessage(message: string): { start: number; end: number } | undefined {
  const match = /(?:stations?|range|span)\s+(?:from\s+)?(-?[\d.]+)\s*(?:m\s*)?(?:\.\.|-|to|through)\s*(-?[\d.]+)/i.exec(message)
    ?? /sStart\s*=?\s*(-?[\d.]+).*sEnd\s*=?\s*(-?[\d.]+)/i.exec(message)
  if (!match) return undefined
  const first = Number(match[1])
  const second = Number(match[2])
  if (!Number.isFinite(first) || !Number.isFinite(second)) return undefined
  return { start: Math.min(first, second), end: Math.max(first, second) }
}

function allowedValuesFromMessage(message: string): number[] | undefined {
  const bounded = /\bbetween\s+(-?[\d.e+]+)\s+(?:and|to)\s+(-?[\d.e+]+)/i.exec(message)
  if (bounded) {
    const values = [Number(bounded[1]), Number(bounded[2])]
    if (values.every(Number.isFinite)) return values
  }
  const lowerBound = /\b(?:at least|minimum(?:\s+\w+){0,3}\s+(?:is\s+)?|below\s+)(-?[\d.e+]+)/i.exec(message)
    ?? /\b(-?[\d.e+]+)\s+(?:is\s+)?below\s+(-?[\d.e+]+)/i.exec(message)
  if (!lowerBound) return undefined
  const value = Number(lowerBound[2] ?? lowerBound[1])
  return Number.isFinite(value) ? [value] : undefined
}

export function mergeRoadEditorChunks(
  previous: RoadEditorBridgeState['chunks'],
  rebuilt: RoadEditorBridgeState['chunks'],
  dirtyOwnerIds: readonly string[],
  network: NonNullable<RoadEditorBridgeState['compilation']>['network'],
): RoadEditorBridgeState['chunks'] {
  if (!network) return rebuilt
  const dirty = new Set(dirtyOwnerIds)
  const valid = new Set([
    ...network.roads.map((road) => road.kind === 'connector' && road.junctionId ? road.junctionId : road.id),
    ...network.junctions.map((junction) => junction.id),
  ])
  return [
    ...previous.filter((chunk) => valid.has(chunk.ownerId) && !dirty.has(chunk.ownerId)),
    ...rebuilt,
  ].sort((left, right) => left.id.localeCompare(right.id))
}

function allRenderOwnerIds(network: NonNullable<RoadEditorBridgeState['compilation']>['network']): string[] {
  if (!network) return []
  return [...new Set([
    ...network.roads.map((road) => road.kind === 'connector' && road.junctionId ? road.junctionId : road.id),
    ...network.junctions.map((junction) => junction.id),
  ])].sort()
}
