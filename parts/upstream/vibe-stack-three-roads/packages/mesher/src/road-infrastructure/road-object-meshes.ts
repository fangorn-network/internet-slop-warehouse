import type { Road, RoadNetwork, RoadObject } from '@three-roads/core'
import { findLaneSection } from '@three-roads/core'
import { surfacePointAt } from '../surface-points.ts'
import { stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import { appendSweptProfile, type SweptProfilePoint } from './swept-profile.ts'
import type { InfrastructureStructuralMesh } from './types.ts'

const ISLAND_DEFAULT_HEIGHT = 0.12
const PLATFORM_DEFAULT_HEIGHT = 0.25
const CURB_BATTER = 0.04
const BODY_EMBED_DEPTH = -0.12
/** Elliptical splitter/refuge nose shaping at both island ends. */
const NOSE_MINIMUM_SCALE = 0.14
const TACTILE_BAND_INSET = 0.25
const TACTILE_BAND_WIDTH = 0.4

/** Extruded bodies for road-frame refuge islands and stop platforms. */
export function buildRoadObjectMeshes(network: RoadNetwork): InfrastructureStructuralMesh[] {
  const result: InfrastructureStructuralMesh[] = []
  for (const road of network.roads) {
    for (const object of road.objects ?? []) {
      if (object.junctionId) continue
      if (object.kind !== 'island' && object.kind !== 'platform') continue
      if (!object.length || !object.width) continue
      for (const [instance, s, t] of objectInstances(object)) {
        const meshes = object.kind === 'island'
          ? buildRefugeIsland(road, object, instance, s, t)
          : buildPlatform(road, object, instance, s, t)
        result.push(...meshes)
      }
    }
  }
  return result.sort((left, right) => left.id.localeCompare(right.id))
}

function objectInstances(object: RoadObject): Array<[string, number, number]> {
  if (!object.repeat) return [[object.id, object.s, object.t]]
  return Array.from({ length: object.repeat.count }, (_, index) => [
    `${object.id}|${index}`,
    object.s + index * object.repeat!.spacing,
    object.repeat!.lateralOffsets?.[index] ?? object.t,
  ])
}

/** Raised curbed island with elliptical noses, e.g. a Mittelinsel or splitter island. */
function buildRefugeIsland(
  road: Road,
  object: RoadObject,
  instanceId: string,
  centerS: number,
  centerT: number,
): InfrastructureStructuralMesh[] {
  const length = object.length!
  const halfWidth = object.width! / 2
  const height = object.height ?? ISLAND_DEFAULT_HEIGHT
  const sStart = Math.max(0, centerS - length / 2)
  const sEnd = Math.min(road.length, centerS + length / 2)
  if (sEnd - sStart < 0.5) return []
  const nose = Math.min(length * 0.25, halfWidth * 2.4, 3)
  const builder = new InfrastructureStructuralMeshBuilder()
  appendSweptProfile(builder, {
    road,
    stationValues: stations(sStart, sEnd, Math.min(1, Math.max(0.35, nose / 3)), true),
    capEnds: true,
    pointAt: (s, t, h) => surfacePointAt(road, findLaneSection(road, s), s, t, h),
    profileAt: (s) => {
      const local = Math.min(s - sStart, sEnd - s)
      const scale = local >= nose
        ? 1
        : Math.max(NOSE_MINIMUM_SCALE, Math.sqrt(Math.max(0, 1 - ((nose - local) / nose) ** 2)))
      const half = halfWidth * scale
      const batter = Math.min(CURB_BATTER, half * 0.6)
      return [
        { t: centerT - half, h: BODY_EMBED_DEPTH },
        { t: centerT - half + batter, h: height },
        { t: centerT + half - batter, h: height },
        { t: centerT + half, h: BODY_EMBED_DEPTH },
      ]
    },
  })
  const mesh = builder.build(`${road.id}|island|${instanceId}`, 'junction-island', 'island-concrete', {
    sourceId: object.id, ownerId: road.id, roadId: road.id, station: centerS, rule: 'road-refuge-island',
  })
  return mesh ? [mesh] : []
}

/** Curbed platform body plus a tactile warning band along the boarding edge. */
function buildPlatform(
  road: Road,
  object: RoadObject,
  instanceId: string,
  centerS: number,
  centerT: number,
): InfrastructureStructuralMesh[] {
  const length = object.length!
  const halfWidth = object.width! / 2
  const height = object.height ?? PLATFORM_DEFAULT_HEIGHT
  const sStart = Math.max(0, centerS - length / 2)
  const sEnd = Math.min(road.length, centerS + length / 2)
  if (sEnd - sStart < 1) return []
  const stationValues = stations(sStart, sEnd, 1.5, true)
  const pointAt = (s: number, t: number, h: number) => surfacePointAt(road, findLaneSection(road, s), s, t, h)

  // Facility-authored stops already raise the lane surface to the platform height;
  // in that case only a thin cap and the skirt are added instead of a second body.
  const referenceZ = pointAt(centerS, centerT + Math.sign(centerT || 1) * (halfWidth + 0.5), 0).z
  const surfaceZ = pointAt(centerS, centerT, 0).z
  const surfaceAlreadyRaised = surfaceZ - referenceZ >= height * 0.7
  const topHeight = surfaceAlreadyRaised ? 0.02 : height

  const body = new InfrastructureStructuralMeshBuilder()
  appendSweptProfile(body, {
    road,
    stationValues,
    capEnds: true,
    pointAt,
    profileAt: () => [
      { t: centerT - halfWidth, h: BODY_EMBED_DEPTH },
      { t: centerT - halfWidth + CURB_BATTER, h: topHeight },
      { t: centerT + halfWidth - CURB_BATTER, h: topHeight },
      { t: centerT + halfWidth, h: BODY_EMBED_DEPTH },
    ],
  })
  const provenance = {
    sourceId: object.id, ownerId: road.id, roadId: road.id, station: centerS, rule: 'road-stop-platform',
  }
  const meshes: InfrastructureStructuralMesh[] = []
  const bodyMesh = body.build(`${road.id}|platform|${instanceId}`, 'platform', 'platform-concrete', provenance)
  if (bodyMesh) meshes.push(bodyMesh)

  // The boarding edge faces the road center; a center island platform boards on both sides.
  const boardingSigns: Array<-1 | 1> = Math.abs(centerT) < 0.75 ? [-1, 1] : [centerT > 0 ? -1 : 1]
  const band = new InfrastructureStructuralMeshBuilder()
  for (const boardingSign of boardingSigns) {
    const edgeT = centerT + boardingSign * (halfWidth - CURB_BATTER)
    const rings = stationValues.map((s) => [
      band.addVertex(pointAt(s, edgeT - boardingSign * TACTILE_BAND_INSET, topHeight + 0.004), s, 0),
      band.addVertex(pointAt(s, edgeT - boardingSign * (TACTILE_BAND_INSET + TACTILE_BAND_WIDTH), topHeight + 0.004), s, 1),
    ])
    for (let index = 0; index < rings.length - 1; index++) {
      const current = rings[index]!
      const next = rings[index + 1]!
      if (boardingSign < 0) band.addQuad(current[0]!, next[0]!, next[1]!, current[1]!)
      else band.addQuad(current[1]!, next[1]!, next[0]!, current[0]!)
    }
  }
  const bandMesh = band.build(`${road.id}|platform-edge|${instanceId}`, 'platform-edge', 'tactile-paving', {
    ...provenance, rule: 'platform-boarding-tactile-band',
  })
  if (bandMesh) meshes.push(bandMesh)
  return meshes
}
