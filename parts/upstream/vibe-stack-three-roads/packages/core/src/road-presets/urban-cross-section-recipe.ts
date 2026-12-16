import type { Lane, LaneMarking } from '../model.ts'

export type UrbanCrossSectionSide = 'forward' | 'opposite'

export type UrbanCycleTreatment = 'none' | 'lane' | 'track'
export type UrbanTramTreatment = 'none' | 'shared' | 'reserved'

export interface UrbanCrossSectionSides<T> {
  forward?: T
  opposite?: T
}

export interface UrbanMedianRecipe {
  width: number
}

export type UrbanCrossSectionBandKind =
  | 'car' | 'bus' | 'bicycle' | 'tram' | 'parking'
  | 'rail' | 'platform'
  | 'median' | 'separator' | 'green'
  | 'shoulder' | 'sidewalk' | 'border' | 'shared'

/** An implicit inner curb transition generated with the resolved road template. */
export interface UrbanCrossSectionCurb {
  width: number
  height: number
  role?: string
}

/** One stable, draggable physical band. Order is center-out independently on each side. */
export interface UrbanCrossSectionBand {
  id: string
  /** Stable lane identity. Defaults to id for newly authored bands. */
  role?: string
  kind: UrbanCrossSectionBandKind
  side: 'left' | 'right'
  order: number
  width: number
  direction: 'forward' | 'opposite' | 'both'
  /** Exact compiled semantics retained when a band came from a RoadTemplateLane. */
  laneType?: Lane['type']
  surface?: Lane['surface']
  /** Internal physical semantics retained from compiled template lanes. */
  verticalEdges?: Lane['verticalEdges']
  level?: boolean
  heights?: Lane['heights']
  access?: Lane['access']
  priorityParticipants?: Lane['priorityParticipants']
  boundaryMarkings?: LaneMarking[]
  /** Generates a non-draggable border ramp immediately inside this band. */
  curb?: UrbanCrossSectionCurb
  raised?: boolean
  markings?: {
    inner?: 'none' | 'solid' | 'broken' | 'edge'
    outer?: 'none' | 'solid' | 'broken' | 'edge'
  }
}

/** Parameters for a two-way urban cross-section, viewed along the reference line. */
export interface UrbanCrossSectionRecipe {
  forwardLanes: number
  oppositeLanes: number
  drivingLaneWidth?: number
  median?: boolean | UrbanMedianRecipe
  cycle?: UrbanCrossSectionSides<UrbanCycleTreatment>
  parking?: UrbanCrossSectionSides<boolean>
  busLanes?: UrbanCrossSectionSides<boolean>
  tram?: UrbanTramTreatment
  shoulders?: UrbanCrossSectionSides<boolean | number>
  sidewalks?: UrbanCrossSectionSides<boolean | number>
  /** Explicit composition takes precedence over the convenience parameters above. */
  bands?: UrbanCrossSectionBand[]
}
