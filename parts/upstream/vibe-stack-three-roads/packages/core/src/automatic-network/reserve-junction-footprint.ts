import type {
  GradeSeparationIntent,
  LaneMarkingIntent,
  LaneObjectIntent,
  RoadAuthoringDocument,
  RoadStroke,
  RoadTemplateSpan,
} from '../authoring-document/document.ts'
import {
  remapObjectAfterTrim,
  remapRangeAfterTrim,
  remapStationAfterTrim,
  type TrimmedRoadStationFrame,
} from '../authoring-document/road-station-remap.ts'
import {
  alignLaneOperationToStroke,
  fitSurfaceElevationAfterTrim,
  fitWeavingAfterTrim,
} from '../authoring-document/automatic-split-attachment-fit.ts'
import { fitFacilityAfterTrim } from '../authoring-document/generated-facility-fit.ts'
import { shiftCubic } from '../geometry/math.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { sliceReferenceLine } from '../geometry/reference-line-slice.ts'
import type { EndpointContact } from './resolve-automatic-network.ts'
import {
  remapStreetscapeAfterRoadTrims,
  type RoadStreetscapeTrimFrame,
} from '../streetscape/streetscape-road-transforms.ts'

const EPSILON = 1e-7

interface RoadTrim extends TrimmedRoadStationFrame, RoadStreetscapeTrimFrame {
  end: number
}

export interface JunctionFootprintReservation {
  endpoints: EndpointContact[]
  setback: number
}

/**
 * Trims approach reference lines for a generated junction and reframes every
 * document-owned station attachment into the retained road coordinates.
 *
 * This operates only on the resolved document. The session's source document
 * remains untouched, so regenerating topology never destroys authored intent.
 */
export function reserveJunctionFootprint(
  document: RoadAuthoringDocument,
  endpoints: EndpointContact[],
  setback: number,
): RoadAuthoringDocument {
  return reserveJunctionFootprints(document, [{ endpoints, setback }])
}

/** Applies all automatic portal trims in one document remap pass. */
export function reserveJunctionFootprints(
  document: RoadAuthoringDocument,
  reservations: readonly JunctionFootprintReservation[],
): RoadAuthoringDocument {
  const setbacks = new Map<string, { start: number; end: number }>()
  for (const { endpoints, setback } of reservations) {
    for (const endpoint of endpoints) {
      const current = setbacks.get(endpoint.road.id) ?? { start: 0, end: 0 }
      current[endpoint.contactPoint] = Math.max(
        current[endpoint.contactPoint],
        setback,
      )
      setbacks.set(endpoint.road.id, current)
    }
  }
  const trims = new Map<string, RoadTrim>()
  const strokes = document.strokes.map((stroke) => {
    const reserved = setbacks.get(stroke.id)
    if (!reserved) return stroke
    const length = referenceLineLength({ geometry: stroke.geometry })
    if (length <= reserved.start + reserved.end + EPSILON) {
      throw new Error(
        `Road ${stroke.id} is too short for its junction portal setbacks`,
      )
    }
    const start = reserved.start
    const end = length - reserved.end
    trims.set(stroke.id, { start, end, length: end - start, originalLength: length })
    return trimStroke(stroke, start, end, length)
  })
  if (trims.size === 0) return document
  return remapAttachments({ ...document, strokes }, document, trims)
}

function trimStroke(
  stroke: RoadStroke,
  start: number,
  end: number,
  originalLength: number,
): RoadStroke {
  return {
    ...stroke,
    geometry: sliceReferenceLine({ geometry: stroke.geometry }, start, end).geometry,
    templateSpans: start > EPSILON
      ? shiftTemplateSpans(stroke.templateSpans, start)
        .filter((span) => span.s < end - start - EPSILON)
      : stroke.templateSpans.filter((span) => span.s < end - EPSILON),
    elevation: shiftProfile(stroke.elevation, start, end),
    superelevation: shiftProfile(stroke.superelevation, start, end),
    links: {
      ...stroke.links,
      predecessor: start > EPSILON ? undefined : stroke.links?.predecessor,
      successor: end < originalLength - EPSILON
        ? undefined
        : stroke.links?.successor,
    },
  }
}

function remapAttachments(
  document: RoadAuthoringDocument,
  previous: RoadAuthoringDocument,
  trims: ReadonlyMap<string, RoadTrim>,
): RoadAuthoringDocument {
  const frame = (roadId: string) => trims.get(roadId)
  const strokes = new Map(document.strokes.map((stroke) => [stroke.id, stroke]))
  const range = <T extends { roadId: string; sStart: number; sEnd: number }>(value: T): T => {
    const trim = frame(value.roadId)
    return trim ? remapRangeAfterTrim(value, trim) : value
  }
  const marking = (value: LaneMarkingIntent): LaneMarkingIntent => {
    const trim = frame(value.roadId)
    if (!trim) return value
    return value.kind === 'arrow'
      ? { ...value, s: remapStationAfterTrim(value.s, trim) }
      : remapRangeAfterTrim(value, trim)
  }
  const object = (value: LaneObjectIntent): LaneObjectIntent => {
    const trim = frame(value.roadId)
    return trim ? remapObjectAfterTrim(value, trim) : value
  }
  const gradeSeparation = (value: GradeSeparationIntent): GradeSeparationIntent => {
    const upperTrim = frame(value.upperRoad.roadId)
    const lowerTrim = frame(value.lowerRoad.roadId)
    return {
      ...value,
      upperRoad: upperTrim
        ? { ...value.upperRoad, s: remapStationAfterTrim(value.upperRoad.s, upperTrim) }
        : value.upperRoad,
      lowerRoad: lowerTrim
        ? { ...value.lowerRoad, s: remapStationAfterTrim(value.lowerRoad.s, lowerTrim) }
        : value.lowerRoad,
      deckExtent: upperTrim ? remapRangeAfterTrim(value.deckExtent, upperTrim) : value.deckExtent,
    }
  }

  const remapped: RoadAuthoringDocument = {
    ...document,
    junctions: document.junctions.map((junction) => ({
      ...junction,
      ports: junction.ports.map((port) => {
        const trim = frame(port.roadId)
        return trim && port.s !== undefined
          ? { ...port, s: remapStationAfterTrim(port.s, trim) }
          : port
      }),
      virtualRange: junction.virtualRange && frame(junction.virtualRange.mainRoadId)
        ? remapRangeAfterTrim(junction.virtualRange, frame(junction.virtualRange.mainRoadId)!)
        : junction.virtualRange,
    })),
    gradeSeparations: document.gradeSeparations?.map(gradeSeparation),
    roadStructures: document.roadStructures?.map(range),
    roadsideFeatures: document.roadsideFeatures?.map(range),
    roadSurfaceElevations: document.roadSurfaceElevations?.map((elevation) => {
      const trim = frame(elevation.roadId)
      return trim ? fitSurfaceElevationAfterTrim(elevation, trim) : elevation
    }),
    weavingSections: document.weavingSections?.map((weaving) => {
      const trim = frame(weaving.roadId)
      return trim ? fitWeavingAfterTrim(weaving, trim) : weaving
    }),
    markings: document.markings?.map(marking),
    objects: document.objects?.map(object),
    regulations: document.regulations?.map(range),
    trafficManagementPlans: document.trafficManagementPlans?.map((plan) => ({
      ...plan,
      phases: plan.phases.map((phase) => ({
        ...phase,
        laneOperations: phase.laneOperations.map((operation) => {
          const remapped = range(operation)
          const stroke = strokes.get(remapped.roadId)
          return stroke ? alignLaneOperationToStroke(remapped, stroke) : remapped
        }),
        regulations: phase.regulations?.map(range),
      })),
    })),
    facilities: document.facilities?.map((facility) => {
      if (facility.kind === 'protected-cycle-corner') return facility
      const trim = frame(facility.strokeId)
      if (!trim) return facility
      return fitFacilityAfterTrim(facility, trim)
    }),
  }
  return remapStreetscapeAfterRoadTrims(previous, remapped, trims)
}

function shiftTemplateSpans(spans: RoadTemplateSpan[], start: number): RoadTemplateSpan[] {
  const sorted = [...spans].sort((left, right) => left.s - right.s)
  const active = sorted.filter((span) => span.s <= start + EPSILON).at(-1)
  if (!active) throw new Error('Road has no active template at its junction portal')
  const first: RoadTemplateSpan = { ...active, s: 0 }
  if (Math.abs(active.s - start) > EPSILON) delete first.transitionLength
  return [first, ...sorted
    .filter((span) => span.s > start + EPSILON)
    .map((span) => ({ ...span, s: span.s - start }))]
}

function shiftProfile<T extends { s: number; a: number; b: number; c: number; d: number }>(
  profile: T[] | undefined,
  start: number,
  end: number,
): T[] | undefined {
  if (!profile) return undefined
  const sorted = [...profile].sort((left, right) => left.s - right.s)
  const active = sorted.filter((record) => record.s <= start + EPSILON).at(-1)
  if (!active) return undefined
  return [
    { ...active, ...shiftCubic(active, start - active.s), s: 0 },
    ...sorted.filter((record) => record.s > start + EPSILON && record.s < end - EPSILON)
      .map((record) => ({ ...record, s: record.s - start })),
  ]
}
