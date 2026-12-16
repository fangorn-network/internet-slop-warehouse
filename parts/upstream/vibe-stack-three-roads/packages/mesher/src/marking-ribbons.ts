import { laneBoundaryOffsetAt, type CorridorSectionTopology, type Road } from '@three-roads/core'
import { surfacePointAt } from './surface-points.ts'
import type { RoadSurfaceBuildOptions, SurfaceBoundary, SurfaceMarking, SurfaceSample } from './types.ts'

export function buildBoundaryMarkings(
  road: Road,
  topology: CorridorSectionTopology,
  boundaries: Map<string, SurfaceBoundary>,
  options: Required<Omit<RoadSurfaceBuildOptions, 'renderOwnerIds'>>,
  interpolateOffsets = false,
): SurfaceMarking[] {
  const section = road.laneSections.find((candidate) => candidate.id === topology.sectionId)
  if (!section) return []
  const offsetNeighbors = interpolateOffsets
    ? boundaryOffsetNeighbors(boundaries)
    : undefined
  const offsetFrames = interpolateOffsets
    ? new Map<string, BoundaryOffsetFrame>()
    : undefined
  return topology.boundaries.flatMap((source) => source.markings.flatMap((marking) => {
    const boundary = boundaries.get(source.id)
    if (!boundary || marking.kind === 'none' || marking.kind === 'curb' || marking.color === 'none') return []
    const start = Math.max(topology.sStart, marking.sStart ?? topology.sStart)
    const end = Math.min(topology.sEnd, marking.sEnd ?? topology.sEnd)
    if (end - start <= 1e-7) return []
    const width = marking.width ?? 0.12
    return stripeLayout(marking.kind, width).flatMap((stripe) => {
      const segments = stripe.broken
        ? dashIntervals(start, end, options.dashLength, options.dashGap)
        : [[start, end] as [number, number]]
      return segments.map(([segmentStart, segmentEnd], index): SurfaceMarking => {
      const stations = dedupeStations([
        segmentStart,
        ...boundary.samples.map((sample) => sample.s).filter((s) => s > segmentStart && s < segmentEnd),
        segmentEnd,
      ])
      const edge = (side: number): SurfaceSample[] => stations.map((s) => {
        const center = laneBoundaryOffsetAt(section, boundary.ordinal, s - section.s) + stripe.offset
        const lateralOffset = center + side * width * 0.5
        const interpolated = interpolateOffsets
          ? boundaryOffsetPoint(
              boundary,
              offsetNeighbors?.get(boundary.id),
              s,
              lateralOffset,
              offsetFrames,
            )
          : undefined
        return {
          s,
          lateralOffset,
          position: interpolated
            ? { ...interpolated, z: interpolated.z + options.markingHeight }
            : surfacePointAt(road, section, s, lateralOffset, options.markingHeight),
        }
      })
      return {
        id: `${source.id}|marking:${marking.id}|${stripe.id}|${index}`,
        sourceId: marking.id,
        ownerId: road.id,
        boundaryId: source.id,
        kind: marking.kind,
        color: marking.color ?? 'white',
        width,
        left: edge(1),
        right: edge(-1),
      }
      })
    })
  }))
}

function boundaryOffsetPoint(
  boundary: SurfaceBoundary,
  neighbor: SurfaceBoundary | undefined,
  station: number,
  lateralOffset: number,
  frames: Map<string, BoundaryOffsetFrame> | undefined,
): SurfaceBoundary['samples'][number]['position'] | undefined {
  if (!neighbor) return undefined
  const key = `${boundary.id}\u0000${station}`
  let frame = frames?.get(key)
  if (!frame) {
    const source = interpolatedBoundarySample(boundary, station)
    const target = interpolatedBoundarySample(neighbor, station)
    if (!source || !target) return undefined
    const lateralSpan = target.lateralOffset - source.lateralOffset
    if (Math.abs(lateralSpan) <= 1e-9) return undefined
    frame = { source, target, lateralSpan }
    frames?.set(key, frame)
  }
  const ratio = (lateralOffset - frame.source.lateralOffset) / frame.lateralSpan
  return {
    x: frame.source.position.x
      + (frame.target.position.x - frame.source.position.x) * ratio,
    y: frame.source.position.y
      + (frame.target.position.y - frame.source.position.y) * ratio,
    z: frame.source.position.z
      + (frame.target.position.z - frame.source.position.z) * ratio,
  }
}

interface BoundaryOffsetFrame {
  source: SurfaceBoundary['samples'][number]
  target: SurfaceBoundary['samples'][number]
  lateralSpan: number
}

function boundaryOffsetNeighbors(
  boundaries: ReadonlyMap<string, SurfaceBoundary>,
): Map<string, SurfaceBoundary> {
  const values = [...boundaries.values()]
  return new Map(values.flatMap((boundary) => {
    const neighbor = values
      .filter((candidate) => candidate.id !== boundary.id)
      .sort((left, right) =>
        Math.abs(left.ordinal - boundary.ordinal)
          - Math.abs(right.ordinal - boundary.ordinal))[0]
    return neighbor ? [[boundary.id, neighbor]] : []
  }))
}

function interpolatedBoundarySample(
  boundary: SurfaceBoundary,
  station: number,
): SurfaceBoundary['samples'][number] | undefined {
  const samples = boundary.samples
  if (samples.length === 0) return undefined
  const exact = samples.find((sample) => Math.abs(sample.s - station) <= 1e-7)
  if (exact) return exact
  const afterIndex = samples.findIndex((sample) => sample.s > station)
  if (afterIndex <= 0) return afterIndex === 0 ? samples[0] : samples.at(-1)
  const before = samples[afterIndex - 1]!
  const after = samples[afterIndex]!
  const ratio = (station - before.s) / (after.s - before.s)
  return {
    s: station,
    lateralOffset: before.lateralOffset
      + (after.lateralOffset - before.lateralOffset) * ratio,
    position: {
      x: before.position.x + (after.position.x - before.position.x) * ratio,
      y: before.position.y + (after.position.y - before.position.y) * ratio,
      z: before.position.z + (after.position.z - before.position.z) * ratio,
    },
  }
}

function dedupeStations(stations: number[]): number[] {
  return stations
    .sort((left, right) => left - right)
    .filter((station, index, sorted) => index === 0 || station - sorted[index - 1] > 1e-7)
}

function stripeLayout(kind: string, width: number): Array<{ id: string; offset: number; broken: boolean }> {
  const separation = width
  if (kind === 'solid-solid') return [
    { id: 'left-solid', offset: separation, broken: false },
    { id: 'right-solid', offset: -separation, broken: false },
  ]
  if (kind === 'solid-broken') return [
    { id: 'left-solid', offset: separation, broken: false },
    { id: 'right-broken', offset: -separation, broken: true },
  ]
  if (kind === 'broken-solid') return [
    { id: 'left-broken', offset: separation, broken: true },
    { id: 'right-solid', offset: -separation, broken: false },
  ]
  return [{ id: kind, offset: 0, broken: kind === 'broken' || kind === 'guide' }]
}

function dashIntervals(start: number, end: number, dashLength: number, dashGap: number): Array<[number, number]> {
  const result: Array<[number, number]> = []
  for (let s = start; s < end - 1e-7; s += dashLength + dashGap) result.push([s, Math.min(end, s + dashLength)])
  return result
}
