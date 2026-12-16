import type { Road, RoadStructure } from "@three-roads/core"
import { InfrastructureStructuralMeshBuilder } from "./structural-mesh-builder.ts"
import {
  appendSweptProfile,
  type SweptProfilePoint,
} from "./swept-profile.ts"
import { tunnelLateralBoundsAt } from "./tunnel-profile.ts"
import { tunnelProvenance } from "./tunnel-provenance.ts"
import type { InfrastructureStructuralMesh } from "./types.ts"

const FIXTURE_SPACING = 6
const FIXTURE_LENGTH = 1.8
const EMERGENCY_MARKER_SPACING = 72

export function buildTunnelLightingMeshes(
  structure: RoadStructure,
  road: Road
): InfrastructureStructuralMesh[] {
  return [
    buildFixtures(structure, road, "housing"),
    buildFixtures(structure, road, "lamp"),
    buildEmergencyMarkers(structure, road),
  ].filter(
    (mesh): mesh is InfrastructureStructuralMesh => mesh !== undefined
  )
}

function buildFixtures(
  structure: RoadStructure,
  road: Road,
  part: "housing" | "lamp"
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  const heightRange =
    part === "housing"
      ? { bottom: 4.06, top: 4.46 }
      : { bottom: 4.13, top: 4.39 }
  const depthRange =
    part === "housing"
      ? { minimum: 0.11, maximum: 0.2 }
      : { minimum: 0.205, maximum: 0.218 }

  for (const center of fixtureStations(structure)) {
    const stationValues = [
      Math.max(structure.sStart, center - FIXTURE_LENGTH * 0.5),
      Math.min(structure.sEnd, center + FIXTURE_LENGTH * 0.5),
    ]
    for (const side of [-1, 1] as const) {
      appendSweptProfile(builder, {
        road,
        stationValues,
        profileAt: (station) =>
          wallBoxProfile(
            structure,
            road,
            station,
            side,
            depthRange.minimum,
            depthRange.maximum,
            heightRange.bottom,
            heightRange.top
          ),
      })
    }
  }

  const isLamp = part === "lamp"
  return builder.build(
    `${structure.id}|light-${part}`,
    isLamp ? "tunnel-light" : "tunnel-light-housing",
    isLamp ? "tunnel-light-emissive" : "tunnel-fixture-housing",
    tunnelProvenance(
      structure,
      isLamp
        ? "authored-tunnel-lighting"
        : "authored-tunnel-light-housings"
    )
  )
}

function buildEmergencyMarkers(
  structure: RoadStructure,
  road: Road
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  for (
    let center = structure.sStart + EMERGENCY_MARKER_SPACING;
    center < structure.sEnd - 1;
    center += EMERGENCY_MARKER_SPACING
  ) {
    const stationValues = [center - 0.22, center + 0.22]
    for (const side of [-1, 1] as const) {
      appendSweptProfile(builder, {
        road,
        stationValues,
        profileAt: (station) =>
          wallBoxProfile(
            structure,
            road,
            station,
            side,
            0.105,
            0.122,
            1.48,
            1.82
          ),
      })
    }
  }
  return builder.build(
    `${structure.id}|emergency-markers`,
    "tunnel-emergency-marker",
    "tunnel-emergency-green",
    tunnelProvenance(structure, "authored-tunnel-emergency-markers")
  )
}

function fixtureStations(structure: RoadStructure): number[] {
  const tunnelLength = structure.sEnd - structure.sStart
  if (tunnelLength <= FIXTURE_LENGTH) {
    return [(structure.sStart + structure.sEnd) * 0.5]
  }
  const stations: number[] = []
  for (
    let station = structure.sStart + FIXTURE_SPACING * 0.5;
    station < structure.sEnd - FIXTURE_LENGTH * 0.5;
    station += FIXTURE_SPACING
  ) {
    stations.push(station)
  }
  return stations
}

function wallBoxProfile(
  structure: RoadStructure,
  road: Road,
  station: number,
  side: -1 | 1,
  minimumDepth: number,
  maximumDepth: number,
  bottomHeight: number,
  topHeight: number
): SweptProfilePoint[] {
  const bounds = tunnelLateralBoundsAt(structure, road, station)
  const wallT = side < 0 ? bounds.minimumT : bounds.maximumT
  const firstT = wallT - side * maximumDepth
  const secondT = wallT - side * minimumDepth
  const minimumT = Math.min(firstT, secondT)
  const maximumT = Math.max(firstT, secondT)
  return [
    { t: minimumT, h: bottomHeight },
    { t: minimumT, h: topHeight },
    { t: maximumT, h: topHeight },
    { t: maximumT, h: bottomHeight },
  ]
}
