import type { RoadAuthoringSession } from '../authoring-session/session-types.ts'
import { evaluatePinnedConstraints } from '../authoring-constraints/constraint-diagnostics.ts'
import { affectedSourceIds } from '../authoring-session/source-index.ts'
import { compileRoadNetwork } from '../compiler/compile-road-network.ts'
import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'
import type {
  CoarseRoadPreview,
  CompileAuthoringRegionOptions,
  IncrementalRoadCompilation,
} from './incremental-compilation-types.ts'

/** Compiles dependency-closed authoring changes into preview or exact canonical output. */
export function compileAuthoringRegion(
  session: RoadAuthoringSession,
  dirtySourceIds: Iterable<string> = session.dirtySourceIds,
  options: CompileAuthoringRegionOptions = {},
): IncrementalRoadCompilation {
  const directSourceIds = [...new Set(dirtySourceIds)].sort()
  const affected = options.dependencyClosure === false
    ? directSourceIds
    : affectedSourceIds(directSourceIds, session.dependencies)
  const affectedSet = new Set(affected)
  const dirtyRoadIds = session.document.strokes
    .filter((stroke) => affectedSet.has(stroke.id))
    .map((stroke) => stroke.id)
    .sort()
  const dirtyJunctionIds = session.document.junctions
    .filter((junction) => affectedSet.has(junction.id)
      || junction.ports.some((port) => affectedSet.has(port.roadId)))
    .map((junction) => junction.id)
    .sort()
  const renderChunkIds = [
    ...dirtyRoadIds.map((id) => `road:${id}`),
    ...dirtyJunctionIds.map((id) => `junction:${id}`),
  ]
  const constraintDiagnostics = evaluatePinnedConstraints(session)

  if ((options.mode ?? 'exact') === 'preview') {
    return {
      mode: 'preview',
      strategy: 'local-preview',
      affectedSourceIds: affected,
      dirtyRoadIds,
      dirtyJunctionIds,
      renderChunkIds,
      constraintDiagnostics,
      previewTopology: previewRoads(session, dirtyRoadIds, options.previewSampleStep ?? 8),
      reusedCompiledRoadIds: [],
      reusedCompiledJunctionIds: [],
    }
  }
  const exact = reuseUnchangedCompilation(
    compileRoadNetwork(session.document, options.previousCompilation ? {
      incremental: {
        previousCompilation: options.previousCompilation,
        dirtyRoadIds,
        dirtyJunctionIds,
      },
      validationProfile: options.validationProfile,
    } : {
      validationProfile: options.validationProfile,
    }),
    options.previousCompilation,
    dirtyRoadIds,
    dirtyJunctionIds,
  )
  return {
    mode: 'exact',
    strategy: options.previousCompilation ? 'incremental-exact' : 'full-network-exact',
    affectedSourceIds: affected,
    dirtyRoadIds,
    dirtyJunctionIds,
    renderChunkIds,
    constraintDiagnostics,
    compilation: exact.compilation,
    reusedCompiledRoadIds: exact.reusedRoadIds,
    reusedCompiledJunctionIds: exact.reusedJunctionIds,
  }
}

function reuseUnchangedCompilation(
  compilation: ReturnType<typeof compileRoadNetwork>,
  previous: ReturnType<typeof compileRoadNetwork> | undefined,
  dirtyRoadIds: string[],
  dirtyJunctionIds: string[],
) {
  if (!compilation.network || !previous?.network) {
    return { compilation, reusedRoadIds: [] as string[], reusedJunctionIds: [] as string[] }
  }
  const dirtyCompiledRoads = new Set(dirtyRoadIds.map((id) => compilation.sourceMap.roads[id]).filter(Boolean))
  for (const junctionId of dirtyJunctionIds) {
    for (const [key, ids] of Object.entries(compilation.sourceMap.maneuvers)) {
      if (key.startsWith(`${junctionId}:`)) ids.forEach((id) => dirtyCompiledRoads.add(id))
    }
  }
  const previousRoads = new Map(previous.network.roads.map((road) => [road.id, road]))
  const previousJunctions = new Map(previous.network.junctions.map((junction) => [junction.id, junction]))
  const reusedRoadIds: string[] = []
  const reusedJunctionIds: string[] = []
  const network = {
    ...compilation.network,
    roads: compilation.network.roads.map((road) => {
      const prior = previousRoads.get(road.id)
      if (!prior || dirtyCompiledRoads.has(road.id)) return road
      reusedRoadIds.push(road.id)
      return prior
    }),
    junctions: compilation.network.junctions.map((junction) => {
      const prior = previousJunctions.get(junction.id)
      if (!prior || dirtyJunctionIds.includes(junction.id)) return junction
      reusedJunctionIds.push(junction.id)
      return prior
    }),
  }
  return { compilation: { ...compilation, network }, reusedRoadIds: reusedRoadIds.sort(), reusedJunctionIds: reusedJunctionIds.sort() }
}

function previewRoads(
  session: RoadAuthoringSession,
  roadIds: string[],
  sampleStep: number,
): CoarseRoadPreview[] {
  if (!Number.isFinite(sampleStep) || sampleStep <= 0) throw new Error('Preview sample step must be positive')
  const ids = new Set(roadIds)
  return session.document.strokes.filter((stroke) => ids.has(stroke.id)).map((stroke) => {
    const referenceLine = { geometry: stroke.geometry }
    const length = referenceLineLength(referenceLine)
    const intervals = Math.max(1, Math.ceil(length / sampleStep))
    return {
      sourceId: stroke.id,
      points: Array.from({ length: intervals + 1 }, (_, index) => {
        const station = length * index / intervals
        const point = evaluateReferenceLine(referenceLine, station)
        return { x: point.x, y: point.y, z: evaluateProfile(stroke.elevation, station) }
      }),
    }
  })
}

function evaluateProfile(
  records: Array<{ s: number; a: number; b: number; c: number; d: number }> | undefined,
  station: number,
): number {
  const record = [...(records ?? [])].sort((left, right) => left.s - right.s)
    .filter((candidate) => candidate.s <= station + 1e-7).at(-1)
  if (!record) return 0
  const offset = station - record.s
  return record.a + record.b * offset + record.c * offset ** 2 + record.d * offset ** 3
}
