import type { Road } from '@three-roads/core'
import { roadPoint } from './road-sampling.ts'
import type { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructurePoint } from './types.ts'

/** One cross-section point as lateral offset and height above the local road surface. */
export interface SweptProfilePoint {
  t: number
  h: number
}

export interface SweptProfileOptions {
  road: Road
  stationValues: number[]
  /**
   * Closed cross-section ring evaluated per station. Points must be ordered like the
   * existing barrier profiles: start at the lowest minimum-t point, rise along the
   * minimum-t side, cross the top toward maximum t, and descend so the implicit
   * closing edge runs back across the bottom.
   */
  profileAt: (station: number) => SweptProfilePoint[]
  /**
   * Faces the swept shell toward the inside of the closed profile. Hollow
   * structures such as tunnels need this winding for one-sided physics.
   */
  inwardFaces?: boolean
  /** Fan-triangulated end caps; requires a convex profile. */
  capEnds?: boolean
  /** Overrides surface projection, e.g. to anchor a profile at absolute elevations. */
  pointAt?: (station: number, t: number, h: number) => InfrastructurePoint
}

/** Sweeps one closed cross-section along road stations with ring-shared vertices. */
export function appendSweptProfile(
  builder: InfrastructureStructuralMeshBuilder,
  options: SweptProfileOptions,
): void {
  const {
    road,
    stationValues,
    profileAt,
    inwardFaces,
    capEnds,
    pointAt,
  } = options
  const project = pointAt ?? ((station: number, t: number, h: number) => roadPoint(road, station, t, h))
  const rings = stationValues.map((station) => {
    const profile = profileAt(station)
    return profile.map(({ t, h }, index) =>
      builder.addVertex(project(station, t, h), station, index / (profile.length - 1)))
  })
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    for (let point = 0; point < current.length; point++) {
      const following = (point + 1) % current.length
      if (inwardFaces) {
        builder.addQuad(
          current[following]!,
          next[following]!,
          next[point]!,
          current[point]!,
        )
      } else {
        builder.addQuad(
          current[point]!,
          next[point]!,
          next[following]!,
          current[following]!,
        )
      }
    }
  }
  if (capEnds && rings.length > 1) {
    const first = rings[0]!
    const last = rings.at(-1)!
    for (let point = 1; point < first.length - 1; point++) {
      builder.addTriangle(first[0]!, first[point + 1]!, first[point]!)
      builder.addTriangle(last[0]!, last[point]!, last[point + 1]!)
    }
  }
}
