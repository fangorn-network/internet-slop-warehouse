import type {
  Road,
  RoadNetwork,
  RoadPhysicalTopology,
  RoadStructure,
} from "@three-roads/core"
import { roadPoint, stations } from "./road-sampling.ts"
import { InfrastructureStructuralMeshBuilder } from "./structural-mesh-builder.ts"
import { appendSweptProfile } from "./swept-profile.ts"
import { buildTunnelFinishMeshes } from "./tunnel-finish.ts"
import { buildTunnelLightingMeshes } from "./tunnel-lighting.ts"
import {
  tunnelLateralBoundsAt,
  tunnelLiningProfile,
  tunnelPortalOuterProfile,
} from "./tunnel-profile.ts"
import { tunnelProvenance } from "./tunnel-provenance.ts"
import type {
  InfrastructureStructuralMesh,
  RoadInfrastructureBuildOptions,
} from "./types.ts"

export function buildTunnelInfrastructure(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  options: Required<RoadInfrastructureBuildOptions>
): InfrastructureStructuralMesh[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  return physicalTopology.roadStructures.flatMap((structure) => {
    if (structure.kind !== "tunnel") return []
    const road = roads.get(structure.roadId)
    if (!road) throw new Error(`Tunnel structure ${structure.id} has no road`)
    return buildTunnelMeshes(structure, road, options)
  })
}

function buildTunnelMeshes(
  structure: RoadStructure,
  road: Road,
  options: Required<RoadInfrastructureBuildOptions>
): InfrastructureStructuralMesh[] {
  const stationValues = stations(
    structure.sStart,
    structure.sEnd,
    Math.min(3, options.structuralSampleLength),
    true
  )
  const meshes = [
    buildTunnelLining(structure, road, stationValues),
    buildTunnelPortal(structure, road, structure.sStart, "start"),
    buildTunnelPortal(structure, road, structure.sEnd, "end"),
    ...buildTunnelFinishMeshes(structure, road, stationValues),
    ...buildTunnelLightingMeshes(structure, road),
  ]
  return meshes.filter(
    (mesh): mesh is InfrastructureStructuralMesh => mesh !== undefined
  )
}

function buildTunnelLining(
  structure: RoadStructure,
  road: Road,
  stationValues: number[]
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  appendSweptProfile(builder, {
    road,
    stationValues,
    profileAt: (station) =>
      tunnelLiningProfile(tunnelLateralBoundsAt(structure, road, station)),
    inwardFaces: true,
  })
  return builder.build(
    `${structure.id}|lining`,
    "tunnel-lining",
    "tunnel-concrete",
    tunnelProvenance(structure, "authored-tunnel-lining")
  )
}

function buildTunnelPortal(
  structure: RoadStructure,
  road: Road,
  station: number,
  end: "start" | "end"
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  const bounds = tunnelLateralBoundsAt(structure, road, station)
  const inner = tunnelLiningProfile(bounds)
  const outer = tunnelPortalOuterProfile(bounds)
  const innerIndices = inner.map(({ t, h }, index) =>
    builder.addVertex(roadPoint(road, station, t, h), index, 0)
  )
  const outerIndices = outer.map(({ t, h }, index) =>
    builder.addVertex(roadPoint(road, station, t, h), index, 1)
  )

  for (let index = 0; index < innerIndices.length; index++) {
    // A road tunnel portal is an inverted-U retaining frame. Closing the
    // profile here would add a concrete sill across the live pavement.
    if (index === innerIndices.length - 1) continue
    const next = (index + 1) % innerIndices.length
    if (end === "start") {
      builder.addQuad(
        innerIndices[index]!,
        outerIndices[index]!,
        outerIndices[next]!,
        innerIndices[next]!
      )
    } else {
      builder.addQuad(
        innerIndices[next]!,
        outerIndices[next]!,
        outerIndices[index]!,
        innerIndices[index]!
      )
    }
  }

  return builder.build(
    `${structure.id}|portal|${end}`,
    "tunnel-portal",
    "tunnel-portal-concrete",
    {
      ...tunnelProvenance(structure, "authored-tunnel-portal"),
      station,
    }
  )
}
