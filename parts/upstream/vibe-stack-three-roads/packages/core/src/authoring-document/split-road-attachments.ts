import type {
  GradeSeparationIntent,
  JunctionIntent,
  LaneMarkingIntent,
  LaneObjectIntent,
  OrdinaryNodeEndpointContact,
  RoadAuthoringDocument,
} from './document.ts'
import {
  objectStationRange,
  remapRangeAfterSplit,
  remapStationAfterSplit,
} from './road-station-remap.ts'
import {
  fitRangeForAutomaticSplit,
  remapStationForAutomaticSplit,
  type AutomaticSplitFrame,
} from './automatic-split-attachment-fit.ts'

/**
 * Reassigns every document-owned road station after one exact stroke split.
 * Ranges crossing the cut are rejected because clipping them would silently
 * change source semantics; generated endpoint trims use a different fit rule.
 */
export function remapDocumentAttachmentsAfterSplit(
  document: RoadAuthoringDocument,
  firstRoadId: string,
  secondRoadId: string,
  splitStation: number,
): RoadAuthoringDocument {
  const range = <T extends { id: string; roadId: string; sStart: number; sEnd: number }>(value: T): T => {
    if (value.roadId !== firstRoadId) return value
    const result = remapRangeAfterSplit(value, splitStation, `${sourceName(value.id)}`)
    return result.side === 'first'
      ? result.value
      : { ...result.value, roadId: secondRoadId }
  }
  const marking = (value: LaneMarkingIntent): LaneMarkingIntent => {
    if (value.roadId !== firstRoadId) return value
    if (value.kind !== 'arrow') return range(value)
    const result = remapStationAfterSplit(value.s, splitStation)
    return result.side === 'first'
      ? value
      : { ...value, roadId: secondRoadId, s: result.station }
  }
  const object = (value: LaneObjectIntent): LaneObjectIntent => {
    if (value.roadId !== firstRoadId) return value
    const result = remapRangeAfterSplit(
      objectStationRange(value),
      splitStation,
      `${sourceName(value.id)}`,
    )
    return result.side === 'first'
      ? value
      : { ...value, roadId: secondRoadId, s: value.s - splitStation }
  }
  const gradeSeparation = (value: GradeSeparationIntent): GradeSeparationIntent => {
    const upper = splitContact(value.upperRoad, firstRoadId, secondRoadId, splitStation)
    const lower = splitContact(value.lowerRoad, firstRoadId, secondRoadId, splitStation)
    if (value.upperRoad.roadId !== firstRoadId) {
      return { ...value, upperRoad: upper, lowerRoad: lower }
    }
    const deck = remapRangeAfterSplit(
      value.deckExtent,
      splitStation,
      `${sourceName(value.id)} deck`,
    )
    if (deck.side !== (upper.roadId === firstRoadId ? 'first' : 'second')) {
      throw new Error(`Grade separation ${value.id} contact and deck would land on different split roads`)
    }
    return {
      ...value,
      upperRoad: upper,
      lowerRoad: lower,
      deckExtent: deck.value,
    }
  }

  return {
    ...document,
    junctions: document.junctions.map((junction) =>
      remapJunctionAfterRoadSplit(junction, firstRoadId, secondRoadId, splitStation)),
    gradeSeparations: document.gradeSeparations?.map(gradeSeparation),
    roadStructures: document.roadStructures?.map(range),
    roadsideFeatures: document.roadsideFeatures?.map(range),
    roadSurfaceElevations: document.roadSurfaceElevations?.map(range),
    weavingSections: document.weavingSections?.map(range),
    markings: document.markings?.map(marking),
    objects: document.objects?.map(object),
    regulations: document.regulations?.map(range),
    trafficManagementPlans: document.trafficManagementPlans?.map((plan) => ({
      ...plan,
      phases: plan.phases.map((phase) => ({
        ...phase,
        laneOperations: phase.laneOperations.map(range),
        regulations: phase.regulations?.map(range),
      })),
    })),
    facilities: document.facilities?.map((facility) => {
      if (facility.kind === 'protected-cycle-corner' || facility.strokeId !== firstRoadId) return facility
      if (facility.kind !== 'traffic-calming-gateway') {
        const result = remapRangeAfterSplit(facility, splitStation, `${sourceName(facility.id)}`)
        return result.side === 'first'
          ? result.value
          : { ...result.value, strokeId: secondRoadId }
      }
      const result = remapRangeAfterSplit(facility, splitStation, `${sourceName(facility.id)}`)
      const remapped = result.side === 'first'
        ? result.value
        : { ...result.value, strokeId: secondRoadId }
      const regulation = remapStationAfterSplit(facility.config.regulationEnd, splitStation)
      if (regulation.side !== result.side) {
        throw new Error(`Facility ${facility.id} regulation spans split s=${splitStation}; split or move it first`)
      }
      return {
        ...remapped,
        config: { ...remapped.config, regulationEnd: regulation.station },
      }
    }),
    ordinaryNodeIntents: remapOrdinaryNodeIntentsAfterRoadSplit(
      document.ordinaryNodeIntents,
      firstRoadId,
      secondRoadId,
    ),
  }
}

export function remapJunctionAfterRoadSplit(
  junction: JunctionIntent,
  firstRoadId: string,
  secondRoadId: string,
  splitStation: number,
  automaticSplit?: AutomaticSplitFrame,
): JunctionIntent {
  const ports = junction.ports.map((port) => {
    if (port.roadId !== firstRoadId) return port
    if (port.s === undefined) {
      return port.contactPoint === 'end' ? { ...port, roadId: secondRoadId } : port
    }
    const result = automaticSplit
      ? remapStationForAutomaticSplit(port.s, automaticSplit)
      : remapStationAfterSplit(port.s, splitStation)
    return result.side === 'first'
      ? port
      : { ...port, roadId: secondRoadId, s: result.station }
  })
  const roadAtPort = (roadId: string, portId: string | undefined): string => {
    if (roadId !== firstRoadId) return roadId
    if (portId !== undefined) {
      const index = junction.ports.findIndex((port) => port.id === portId)
      if (index >= 0) return ports[index]!.roadId
    }
    const candidates = ports.filter((_, index) => junction.ports[index]!.roadId === firstRoadId)
    return candidates.length === 1 ? candidates[0]!.roadId : firstRoadId
  }
  const priorityRoadIds = junction.priorityRoadIds?.flatMap((roadId) => {
    if (roadId !== firstRoadId) return [roadId]
    const replacements = ports
      .filter((_, index) => junction.ports[index]!.roadId === firstRoadId)
      .map((port) => port.roadId)
    return [...new Set(replacements.length > 0 ? replacements : [firstRoadId])]
  })
  const virtualRange = junction.virtualRange?.mainRoadId === firstRoadId
    ? (() => {
        const result = automaticSplit
          ? fitRangeForAutomaticSplit(junction.virtualRange!, automaticSplit)[0]!
          : remapRangeAfterSplit(
              junction.virtualRange!,
              splitStation,
              `Junction ${junction.id} virtual range`,
            )
        return {
          ...result.value,
          mainRoadId: result.side === 'first' ? firstRoadId : secondRoadId,
        }
      })()
    : junction.virtualRange

  return {
    ...junction,
    ports,
    virtualRange,
    maneuvers: junction.maneuvers.map((maneuver) => ({
      ...maneuver,
      fromRoadId: roadAtPort(maneuver.fromRoadId, maneuver.fromPortId),
      toRoadId: roadAtPort(maneuver.toRoadId, maneuver.toPortId),
    })),
    laneContinuations: junction.laneContinuations?.map((continuation) => ({
      ...continuation,
      fromRoadId: roadAtPort(continuation.fromRoadId, continuation.fromPortId),
      toRoadId: roadAtPort(continuation.toRoadId, continuation.toPortId),
    })),
    trafficStreams: junction.trafficStreams?.map((stream) => ({
      ...stream,
      roadId: roadAtPort(stream.roadId, stream.portId),
    })),
    terminalProtections: junction.terminalProtections?.map((protection) => ({
      ...protection,
      roadId: roadAtPort(protection.roadId, undefined),
    })),
    priorityRoadIds,
  }
}

function splitContact<T extends { roadId: string; s: number }>(
  value: T,
  firstRoadId: string,
  secondRoadId: string,
  splitStation: number,
): T {
  if (value.roadId !== firstRoadId) return value
  const result = remapStationAfterSplit(value.s, splitStation)
  return result.side === 'first'
    ? value
    : { ...value, roadId: secondRoadId, s: result.station }
}

function splitEndpointContact<T extends OrdinaryNodeEndpointContact>(
  value: T,
  firstRoadId: string,
  secondRoadId: string,
): T {
  return value.roadId === firstRoadId && value.contactPoint === 'end'
    ? { ...value, roadId: secondRoadId }
    : value
}

export function remapOrdinaryNodeIntentsAfterRoadSplit(
  intents: RoadAuthoringDocument['ordinaryNodeIntents'],
  firstRoadId: string,
  secondRoadId: string,
): RoadAuthoringDocument['ordinaryNodeIntents'] {
  return intents?.map((intent) => {
    // An overlay captured from a previously resolved interior junction already
    // names both deterministic split children. Rewriting its original-road
    // `end` contact again would collapse both approaches onto one child.
    if (intent.contacts.some(({ roadId }) => roadId === secondRoadId)) return intent
    return {
      ...intent,
      contacts: intent.contacts.map((contact) =>
        splitEndpointContact(contact, firstRoadId, secondRoadId)),
      prohibitedMovements: intent.prohibitedMovements?.map((movement) => ({
        from: splitEndpointContact(movement.from, firstRoadId, secondRoadId),
        to: splitEndpointContact(movement.to, firstRoadId, secondRoadId),
      })),
      movementMappings: intent.movementMappings?.map((movement) => ({
        from: splitEndpointContact(movement.from, firstRoadId, secondRoadId),
        to: splitEndpointContact(movement.to, firstRoadId, secondRoadId),
      })),
    }
  })
}

function sourceName(id: string): string {
  return `Road-owned source ${id}`
}
