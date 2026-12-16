import type { Road, RoadStructure } from "@three-roads/core"
import { InfrastructureStructuralMeshBuilder } from "./structural-mesh-builder.ts"
import {
  appendSweptProfile,
  type SweptProfilePoint,
} from "./swept-profile.ts"
import {
  TUNNEL_CEILING_HEIGHT,
  TUNNEL_ROOF_CHAMFER_WIDTH,
  TUNNEL_WALL_HEIGHT,
  tunnelLateralBoundsAt,
} from "./tunnel-profile.ts"
import { tunnelProvenance } from "./tunnel-provenance.ts"
import type { InfrastructureStructuralMesh } from "./types.ts"

const PANEL_DEPTH = 0.055
const PANEL_THICKNESS = 0.045
const LOWER_BAND_TOP = 1.35
const PANEL_JOINT_SPACING = 3
const PANEL_JOINT_WIDTH = 0.045

export function buildTunnelFinishMeshes(
  structure: RoadStructure,
  road: Road,
  stationValues: number[]
): InfrastructureStructuralMesh[] {
  return [
    buildWallFinish(
      structure,
      road,
      stationValues,
      "tunnel-lower-band",
      "tunnel-lower-band",
      0.06,
      LOWER_BAND_TOP
    ),
    buildWallFinish(
      structure,
      road,
      stationValues,
      "tunnel-wall-panel",
      "tunnel-wall-panel",
      LOWER_BAND_TOP + 0.04,
      TUNNEL_WALL_HEIGHT - 0.12
    ),
    buildCeilingPanels(structure, road, stationValues),
    buildServiceRails(structure, road, stationValues),
    buildPanelJoints(structure, road),
  ].filter(
    (mesh): mesh is InfrastructureStructuralMesh => mesh !== undefined
  )
}

function buildWallFinish(
  structure: RoadStructure,
  road: Road,
  stationValues: number[],
  kind: "tunnel-wall-panel" | "tunnel-lower-band",
  materialClass: string,
  bottomHeight: number,
  topHeight: number
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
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
          PANEL_DEPTH,
          PANEL_DEPTH + PANEL_THICKNESS,
          bottomHeight,
          topHeight
        ),
    })
  }
  return builder.build(
    `${structure.id}|${kind}`,
    kind,
    materialClass,
    tunnelProvenance(structure, `authored-${kind}`)
  )
}

function buildCeilingPanels(
  structure: RoadStructure,
  road: Road,
  stationValues: number[]
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  appendSweptProfile(builder, {
    road,
    stationValues,
    profileAt: (station) => {
      const bounds = tunnelLateralBoundsAt(structure, road, station)
      return boxProfile(
        bounds.minimumT + TUNNEL_ROOF_CHAMFER_WIDTH + 0.08,
        bounds.maximumT - TUNNEL_ROOF_CHAMFER_WIDTH - 0.08,
        TUNNEL_CEILING_HEIGHT - 0.09,
        TUNNEL_CEILING_HEIGHT - 0.035
      )
    },
  })
  return builder.build(
    `${structure.id}|ceiling-panels`,
    "tunnel-ceiling-panel",
    "tunnel-ceiling-panel",
    tunnelProvenance(structure, "authored-tunnel-ceiling-panels")
  )
}

function buildServiceRails(
  structure: RoadStructure,
  road: Road,
  stationValues: number[]
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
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
          0.1,
          0.24,
          0.7,
          0.88
        ),
    })
  }
  return builder.build(
    `${structure.id}|service-rails`,
    "tunnel-service-rail",
    "tunnel-service-rail-steel",
    tunnelProvenance(structure, "authored-tunnel-service-rails")
  )
}

function buildPanelJoints(
  structure: RoadStructure,
  road: Road
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  for (
    let station = structure.sStart + PANEL_JOINT_SPACING;
    station < structure.sEnd - 0.2;
    station += PANEL_JOINT_SPACING
  ) {
    const stationValues = [
      Math.max(structure.sStart, station - PANEL_JOINT_WIDTH * 0.5),
      Math.min(structure.sEnd, station + PANEL_JOINT_WIDTH * 0.5),
    ]
    for (const side of [-1, 1] as const) {
      appendSweptProfile(builder, {
        road,
        stationValues,
        profileAt: (sampleStation) =>
          wallBoxProfile(
            structure,
            road,
            sampleStation,
            side,
            PANEL_DEPTH + PANEL_THICKNESS + 0.002,
            PANEL_DEPTH + PANEL_THICKNESS + 0.012,
            LOWER_BAND_TOP + 0.04,
            TUNNEL_WALL_HEIGHT - 0.12
          ),
      })
    }
  }
  return builder.build(
    `${structure.id}|wall-joints`,
    "tunnel-wall-joint",
    "tunnel-wall-joint",
    tunnelProvenance(structure, "authored-tunnel-wall-joints")
  )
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
  return boxProfile(
    wallT - side * maximumDepth,
    wallT - side * minimumDepth,
    bottomHeight,
    topHeight
  )
}

function boxProfile(
  firstT: number,
  secondT: number,
  bottomHeight: number,
  topHeight: number
): SweptProfilePoint[] {
  const minimumT = Math.min(firstT, secondT)
  const maximumT = Math.max(firstT, secondT)
  return [
    { t: minimumT, h: bottomHeight },
    { t: minimumT, h: topHeight },
    { t: maximumT, h: topHeight },
    { t: maximumT, h: bottomHeight },
  ]
}
