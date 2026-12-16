import {
  findLaneSection,
  junctionBandCorridors,
  laneOffsetsAt,
  physicalBandPosition,
  roadToWorld,
  type BandPosition,
  type JunctionBandContact,
  type JunctionBandCorridor,
  type Road,
  type RoadAuthoringDocument,
  type RoadNetwork,
  type RoadStreetscapeRailAnchor,
  type RoadStreetscapeTrackIntent,
} from "@three-roads/core"
import { corridorStationOffsets } from "./corridor-phase.ts"
import { resolvePlacementRails } from "./placement-rails.ts"

/**
 * Carries authored continuous streetscape across a node.
 *
 * A track belongs to exactly one road, and reserving a junction footprint trims
 * that road back to its portal — so without this every kerb line, tree row,
 * lamp run, and barrier stops dead at each node, including a plain two-arm
 * extension. Each physical-band connector inside the junction re-hosts the
 * track that rides the band it continues, which keeps the run unbroken while
 * never proposing furniture on a driving connector.
 */
export function junctionStreetscapeTracks(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
): RoadStreetscapeTrackIntent[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const sourceTracks = (document.streetscape?.tracks ?? []).filter((track) =>
    track.enabled !== false
    // A `single` track marks one spot on one road; repeating it inside a node
    // would duplicate the object, not continue it.
    && track.placement !== "single")
  if (sourceTracks.length === 0) return []
  const corridorOffsets = corridorStationOffsets(network, document)

  return junctionBandCorridors(network).flatMap((corridor) => {
    const connector = roads.get(corridor.connectorRoadId)
    if (!connector || connector.length <= 0.05) return []
    const candidates = corridor.contacts.flatMap((contact, index) => {
      const road = roads.get(contact.roadId)
      if (!road) return []
      return sourceTracks
        .filter((track) => track.roadId === contact.roadId
          && trackRidesBand(road, track, contact, corridor.position))
        .map((track) => ({ track, road, contact, connectorStation: index === 0 ? 0 : connector.length }))
    })
    // Both approaches usually author the same runs, so the band is described
    // twice. Carrying every candidate would double the furniture inside the
    // node; carrying only one would drop the lamps in favour of the fence. Group
    // by what a run actually is — the same assets on the same kind of rail — and
    // continue each group once, from the dominant approach where there is one.
    const runs = new Map<string, typeof candidates>()
    for (const candidate of candidates) {
      const key = runIdentity(candidate.track)
      runs.set(key, [...(runs.get(key) ?? []), candidate])
    }
    return [...runs.values()].flatMap((group) => {
      const chosen = [...group].sort((left, right) =>
        Number(right.contact.roadId === corridor.dominantRoadId)
        - Number(left.contact.roadId === corridor.dominantRoadId)
        || left.track.id.localeCompare(right.track.id))[0]!
      return [carriedTrack(
        chosen.track,
        corridor,
        connector,
        chosen,
        corridorOffsets.get(chosen.contact.roadId) ?? 0,
      )]
    })
  })
}

/** What makes two approaches' tracks the same run: same assets, same kind of rail. */
function runIdentity(track: RoadStreetscapeTrackIntent): string {
  return [
    track.category,
    track.rail.kind,
    track.anchor,
    ...track.events.map(({ assetSlot }) => assetSlot).sort(),
  ].join("|")
}

interface CarrySource {
  road: Road
  contact: JunctionBandContact
  connectorStation: number
}

function carriedTrack(
  source: RoadStreetscapeTrackIntent,
  corridor: JunctionBandCorridor,
  connector: Road,
  carry: CarrySource,
  corridorOffset: number,
): RoadStreetscapeTrackIntent {
  const id = `${source.id}|junction|${corridor.junctionId}|${connector.id}`
  const band = connectorBandLane(connector)
  const anchor = bandAnchor(source)
  const flipped = connectorLateralIsFlipped(connector, carry)
  return {
    ...structuredClone(source),
    id,
    // Instance ids are built from the lineage, so inheriting the source's would
    // make every connector continuing the same run mint identical instances and
    // all but one would be deduplicated away. The carried id is stable across
    // recompiles, so overrides still stick to it.
    lineageId: id,
    name: source.name ? `${source.name} across ${corridor.junctionId}` : undefined,
    roadId: connector.id,
    sStart: 0,
    sEnd: connector.length,
    rangeMode: "full-road",
    // A band connector is a one-lane road holding exactly the band it carries,
    // so selecting that lane by type is orientation-independent — unlike a
    // road-edge or lane-role rail, which would have to guess the connector's
    // own left and right.
    rail: band
      ? {
        kind: "lane-type",
        laneTypes: [band.type],
        side: band.id > 0 ? "left" : "right",
        ordinal: "outermost",
      }
      : source.rail,
    // A connector built against its approach's direction numbers its lane
    // boundaries the other way round, so the kerb the track hugged becomes the
    // opposite edge. Mirroring the anchor and the offset together keeps the run
    // on the same physical line through the node.
    anchor: flipped ? flipAnchor(anchor) : anchor,
    lateralOffset: flipped ? -source.lateralOffset : source.lateralOffset,
    ...carriedPhase(source, carry, corridorOffset),
    sideMode: "paired",
  }
}

/**
 * Continues the approach's rhythm through the node rather than restarting it.
 *
 * A connector's stationing has nothing to do with the road it continues, so a
 * carried track left on its own phase beats against the run it belongs to and
 * opens a visible double gap at every junction. Both the source's phase origin
 * and the connector's direction can run either way, so the offset is resolved
 * in a shared coordinate that increases into the node.
 */
function carriedPhase(
  source: RoadStreetscapeTrackIntent,
  carry: CarrySource,
  corridorOffset: number,
): Pick<RoadStreetscapeTrackIntent, "phase" | "phaseOrigin"> {
  const period = source.period
  const phaseOrigin = carry.connectorStation === 0 ? "road-start" as const : "road-end" as const
  // A continuous run is tiled, not beaten out: its elements are segments that
  // butt against each other, so it has to start flush at the connector and
  // cover it end to end. Leaving a partial period at either end would open a
  // gap in a guardrail.
  if (source.placement === "continuous") return { phase: 0, phaseOrigin: "road-start" }
  if (!(period > 0)) return { phase: 0, phaseOrigin }
  const portal = carry.contact.station
  const length = carry.road.length
  const portalCoordinate = source.phaseOrigin === "road-end"
    ? length - portal
    : source.phaseOrigin === "corridor"
      ? corridorOffset + portal
      : portal
  const coordinateDirection = source.phaseOrigin === "road-end" ? -1 : 1
  // Travel into the node runs with the approach's stationing when the corridor
  // leaves its far end, and against it when it leaves the near end.
  const stationDirection = Math.abs(portal - length) <= Math.abs(portal) ? 1 : -1
  const sourcePhase = (source.phase ?? 0)
    + (source.sideMode === "staggered" && carry.contact.side === "right" ? period * 0.5 : 0)
  const residual = modulo(portalCoordinate - sourcePhase, period)
  return {
    phase: modulo(-residual * coordinateDirection * stationDirection, period),
    phaseOrigin,
  }
}

function modulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor
}

/**
 * A road-edge rail rides the outermost boundary of the whole cross-section,
 * which on a band connector is that band's far edge. Every other rail already
 * carries its own anchor.
 */
function bandAnchor(track: RoadStreetscapeTrackIntent): RoadStreetscapeRailAnchor {
  return track.rail.kind === "road-edge" ? "outer" : track.anchor
}

function flipAnchor(anchor: RoadStreetscapeRailAnchor): RoadStreetscapeRailAnchor {
  if (anchor === "inner") return "outer"
  if (anchor === "outer") return "inner"
  return "center"
}

/**
 * Decides whether the connector numbers its lane boundaries the same way round
 * as the approach it leaves, by asking which of its own band edges lands on the
 * approach's outer edge.
 */
function connectorLateralIsFlipped(connector: Road, carry: CarrySource): boolean {
  const band = connectorBandLane(connector)
  const sourceSection = findLaneSection(carry.road, carry.contact.station)
  const sourceLane = sourceSection.lanes.find(({ id }) => id === carry.contact.laneId)
  if (!band || !sourceLane) return false
  const sourceOffsets = laneOffsetsAt(sourceSection, sourceLane.id, carry.contact.station - sourceSection.s)
  const sourceOuter = roadToWorld(carry.road, carry.contact.station, sourceOffsets.outer)
  const connectorSection = findLaneSection(connector, carry.connectorStation)
  const offsets = laneOffsetsAt(connectorSection, band.id, carry.connectorStation - connectorSection.s)
  const toInner = roadToWorld(connector, carry.connectorStation, offsets.inner)
  const toOuter = roadToWorld(connector, carry.connectorStation, offsets.outer)
  return planarDistance(toInner, sourceOuter) < planarDistance(toOuter, sourceOuter)
}

function connectorBandLane(connector: Road) {
  return connector.laneSections[0]?.lanes.find(({ id }) => id !== 0)
}

function planarDistance(
  first: { x: number; y: number },
  second: { x: number; y: number },
): number {
  return Math.hypot(first.x - second.x, first.y - second.y)
}

/**
 * Decides whether a track rides the band this corridor continues. Matching on
 * side and cross-section position is what stops a kerbside tree row from being
 * offered to a median corridor, or a central barrier to a footway.
 */
function trackRidesBand(
  road: Road,
  track: RoadStreetscapeTrackIntent,
  contact: JunctionBandContact,
  position: BandPosition,
): boolean {
  const portal = Math.max(0, Math.min(road.length, contact.station))
  // Runs commonly stop a little short of their road's end — a preset barrier
  // insets a couple of metres — so reaching the portal within one repeat still
  // counts as running into the node. A track that stops further back was meant
  // to stop, and is left alone.
  const reach = Math.max(track.period, 1)
  if (portal < track.sStart - reach || portal > track.sEnd + reach) return false
  const station = Math.min(Math.max(portal, track.sStart), track.sEnd)
  return resolvePlacementRails(road, { ...track, lateralOffset: 0 }, station)
    .some((rail) => rail.side === contact.side
      && railBandPosition(road, station, rail.laneRole, track) === position)
}

function railBandPosition(
  road: Road,
  station: number,
  laneRole: string | undefined,
  track: RoadStreetscapeTrackIntent,
): BandPosition | undefined {
  if (track.rail.kind === "median") return "inner"
  // A road-edge rail is pinned to the outermost boundary by construction.
  if (track.rail.kind === "road-edge" || laneRole === undefined) return "outer"
  const section = findLaneSection(road, station)
  const lane = section.lanes.find((candidate) => candidate.sourceRole === laneRole)
  return lane ? physicalBandPosition(section, lane) : undefined
}
