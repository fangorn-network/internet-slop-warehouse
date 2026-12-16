import type { Road } from '@three-roads/core'
import { roadPoint } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructurePoint } from './types.ts'

export interface AlignmentPrismOptions {
  road: Road
  stationValues: number[]
  lateralAt: (station: number) => number
  width: number
  bottomHeight: number
  topHeight: number
  /** Overrides surface projection, e.g. to follow raised or level lane surfaces. */
  pointAt?: (station: number, t: number, height: number) => InfrastructurePoint
}

/** Appends one closed prism whose rings are shared by every adjacent alignment span. */
export function appendAlignmentPrism(
  builder: InfrastructureStructuralMeshBuilder,
  options: AlignmentPrismOptions,
): void {
  const { road, stationValues, lateralAt, width, bottomHeight, topHeight } = options
  const project = options.pointAt ?? ((station: number, t: number, height: number) => roadPoint(road, station, t, height))
  const rings = stationValues.map((station) => {
    const center = lateralAt(station)
    const minimumT = center - width / 2
    const maximumT = center + width / 2
    return [
      builder.addVertex(project(station, minimumT, topHeight), station, 0),
      builder.addVertex(project(station, maximumT, topHeight), station, 1),
      builder.addVertex(project(station, maximumT, bottomHeight), station, 1),
      builder.addVertex(project(station, minimumT, bottomHeight), station, 0),
    ]
  })

  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    builder.addQuad(current[0]!, next[0]!, next[1]!, current[1]!)
    builder.addQuad(current[3]!, current[2]!, next[2]!, next[3]!)
    builder.addQuad(current[0]!, current[3]!, next[3]!, next[0]!)
    builder.addQuad(current[1]!, next[1]!, next[2]!, current[2]!)
  }

  if (rings.length > 1) {
    const first = rings[0]!
    const last = rings.at(-1)!
    builder.addQuad(first[0]!, first[1]!, first[2]!, first[3]!)
    builder.addQuad(last[3]!, last[2]!, last[1]!, last[0]!)
  }
}
