import type {
  GradeSeparationIntent,
  LaneMarkingIntent,
  LaneObjectIntent,
  RoadAuthoringDocument,
} from './document.ts'
import {
  alignLaneOperationToStroke,
  fitObjectForAutomaticSplit,
  fitRangeForAutomaticSplit,
  fitSurfaceElevationAfterAutomaticSplit,
  fitWeavingAfterAutomaticSplit,
  remapStationForAutomaticSplit,
  type AutomaticSplitFrame,
  type AutomaticSplitSide,
} from './automatic-split-attachment-fit.ts'
import { fitFacilityAfterAutomaticSplit } from './generated-facility-fit.ts'
import {
  remapJunctionAfterRoadSplit,
  remapOrdinaryNodeIntentsAfterRoadSplit,
} from './split-road-attachments.ts'

/**
 * Fits road-owned sources in a generated resolved-document split. The caller
 * operates on a clone, so automatic topology never mutates authored intent.
 */
export function fitDocumentAttachmentsAfterAutomaticSplit(
  document: RoadAuthoringDocument,
  firstRoadId: string,
  secondRoadId: string,
  splitStation: number,
  sourceLength: number,
): RoadAuthoringDocument {
  const split: AutomaticSplitFrame = { splitStation, sourceLength }
  const roadId = (side: AutomaticSplitSide): string => side === 'first' ? firstRoadId : secondRoadId
  const sideForRoad = (candidate: string | undefined): AutomaticSplitSide | undefined =>
    candidate === firstRoadId ? 'first' : candidate === secondRoadId ? 'second' : undefined

  const facilities = document.facilities?.map((facility) => {
    if (facility.kind === 'protected-cycle-corner' || facility.strokeId !== firstRoadId) return facility
    const placement = fitFacilityAfterAutomaticSplit(facility, split)
    return { ...placement.value, strokeId: roadId(placement.side) }
  })
  const facilityRoads = new Map(facilities?.flatMap((facility) =>
    facility.kind === 'protected-cycle-corner' ? [] : [[facility.id, facility.strokeId] as const]))
  const forcedSide = (value: unknown): AutomaticSplitSide | undefined => {
    const facilityId = sourceReference(value, 'facilityId')
    return sideForRoad(facilityId ? facilityRoads.get(facilityId) : undefined)
  }

  const singleRange = <T extends { roadId: string; sStart: number; sEnd: number }>(
    value: T,
    force = forcedSide(value),
  ): T => {
    if (value.roadId !== firstRoadId) return value
    const [placement] = fitRangeForAutomaticSplit(value, split, { forcedSide: force })
    return { ...placement!.value, roadId: roadId(placement!.side) }
  }
  const fragmentableRange = <T extends { id: string; roadId: string; sStart: number; sEnd: number }>(
    value: T,
  ): T[] => {
    if (value.roadId !== firstRoadId) return [value]
    const force = forcedSide(value)
    const placements = fitRangeForAutomaticSplit(value, split, {
      forcedSide: force,
      fragmentWhenNecessary: force === undefined,
    })
    return placements.map((placement, index) => ({
      ...placement.value,
      id: placements.length > 1 && index > 0
        ? `${value.id}|automatic-part|${secondRoadId}`
        : value.id,
      roadId: roadId(placement.side),
    }))
  }

  const roadStructures = document.roadStructures?.map((structure) => singleRange(structure))
  const structureRoads = new Map(roadStructures?.map((structure) => [structure.id, structure.roadId]))
  const strokes = new Map(document.strokes.map((stroke) => [stroke.id, stroke]))
  const marking = (value: LaneMarkingIntent): LaneMarkingIntent[] => {
    if (value.roadId !== firstRoadId) return [value]
    if (value.kind !== 'arrow') return fragmentableRange(value)
    const station = remapStationForAutomaticSplit(value.s, split, forcedSide(value))
    return [{ ...value, roadId: roadId(station.side), s: station.station }]
  }
  const object = (value: LaneObjectIntent): LaneObjectIntent => {
    if (value.roadId !== firstRoadId) return value
    const structureSide = sideForRoad(value.structureId ? structureRoads.get(value.structureId) : undefined)
    const placement = fitObjectForAutomaticSplit(value, split, structureSide ?? forcedSide(value))
    return { ...placement.value, roadId: roadId(placement.side) }
  }
  const gradeSeparation = (value: GradeSeparationIntent): GradeSeparationIntent => {
    const structureSide = sideForRoad(value.structureId ? structureRoads.get(value.structureId) : undefined)
    const deck = value.upperRoad.roadId === firstRoadId
      ? fitRangeForAutomaticSplit(value.deckExtent, split, { forcedSide: structureSide })[0]!
      : undefined
    const upper = value.upperRoad.roadId === firstRoadId
      ? remapStationForAutomaticSplit(value.upperRoad.s, split, deck?.side)
      : undefined
    const lower = value.lowerRoad.roadId === firstRoadId
      ? remapStationForAutomaticSplit(value.lowerRoad.s, split)
      : undefined
    return {
      ...value,
      upperRoad: upper
        ? { ...value.upperRoad, roadId: roadId(upper.side), s: upper.station }
        : value.upperRoad,
      lowerRoad: lower
        ? { ...value.lowerRoad, roadId: roadId(lower.side), s: lower.station }
        : value.lowerRoad,
      deckExtent: deck?.value ?? value.deckExtent,
    }
  }

  return {
    ...document,
    junctions: document.junctions.map((junction) =>
      remapJunctionAfterRoadSplit(junction, firstRoadId, secondRoadId, splitStation, split)),
    gradeSeparations: document.gradeSeparations?.map(gradeSeparation),
    roadStructures,
    roadsideFeatures: document.roadsideFeatures?.flatMap(fragmentableRange),
    roadSurfaceElevations: document.roadSurfaceElevations?.map((elevation) => {
      if (elevation.roadId !== firstRoadId) return elevation
      const placement = fitSurfaceElevationAfterAutomaticSplit(elevation, split, forcedSide(elevation))
      return { ...placement.value, roadId: roadId(placement.side) }
    }),
    weavingSections: document.weavingSections?.map((weaving) => {
      if (weaving.roadId !== firstRoadId) return weaving
      const placement = fitWeavingAfterAutomaticSplit(weaving, split)
      return { ...placement.value, roadId: roadId(placement.side) }
    }),
    markings: document.markings?.flatMap(marking),
    objects: document.objects?.map(object),
    regulations: document.regulations?.flatMap(fragmentableRange),
    trafficManagementPlans: document.trafficManagementPlans?.map((plan) => ({
      ...plan,
      phases: plan.phases.map((phase) => ({
        ...phase,
        laneOperations: phase.laneOperations.flatMap((operation) =>
          fragmentableRange(operation).map((fitted) => {
            const stroke = strokes.get(fitted.roadId)
            return stroke ? alignLaneOperationToStroke(fitted, stroke) : fitted
          })),
        regulations: phase.regulations?.flatMap(fragmentableRange),
      })),
    })),
    facilities,
    ordinaryNodeIntents: remapOrdinaryNodeIntentsAfterRoadSplit(
      document.ordinaryNodeIntents,
      firstRoadId,
      secondRoadId,
    ),
  }
}

function sourceReference(value: unknown, key: string): string | undefined {
  if (!value || typeof value !== 'object' || !(key in value)) return undefined
  const candidate = (value as Record<string, unknown>)[key]
  return typeof candidate === 'string' ? candidate : undefined
}
