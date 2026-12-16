import { roadsideDitchCrossSectionAt, roadsideRetainingWallCrossSectionAt } from '../geometry/roadside-feature.ts'
import { findLaneSection } from '../lanes/lane-geometry.ts'
import type { RoadNetwork } from '../model.ts'
import type { ValidationDiagnostic } from './validation.ts'

export function validateCompiledRoadsideFeatures(network: RoadNetwork): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const ids = new Set<string>()
  for (const feature of network.roadsideFeatures ?? []) {
    if (ids.has(feature.id)) diagnostics.push(error(feature.roadId, 'duplicate-roadside-feature-id', `Duplicate roadside feature ${feature.id}`))
    ids.add(feature.id)
    const road = network.roads.find((candidate) => candidate.id === feature.roadId)
    if (!road) {
      diagnostics.push(error(feature.roadId, 'roadside-feature-road-missing', `Roadside feature ${feature.id} has no road`))
      continue
    }
    const invalidSection = feature.kind === 'ditch'
      ? feature.gap < 0 || feature.depth <= 0 || feature.bottomWidth <= 0 || feature.sideSlope <= 0
      : feature.gap < 0 || feature.thickness <= 0 || feature.heightStart <= 0 || feature.heightEnd <= 0
    if (feature.sStart < 0 || feature.sEnd > road.length || feature.sEnd <= feature.sStart || invalidSection) {
      diagnostics.push(error(road.id, 'roadside-feature-properties-invalid', `Roadside feature ${feature.id} has invalid properties`))
      continue
    }
    const stations = [feature.sStart, feature.sEnd, ...road.laneSections.map((section) => section.s)]
      .filter((s) => s >= feature.sStart - 1e-7 && s <= feature.sEnd + 1e-7)
    for (const station of stations) {
      const section = findLaneSection(road, station)
      const lane = section.lanes.find((candidate) => candidate.sourceRole === feature.laneRole)
      if (!lane || lane.id === 0 || (lane.id > 0 ? 'left' : 'right') !== feature.side) {
        diagnostics.push(error(road.id, 'roadside-feature-lane-binding-invalid', `Roadside feature ${feature.id} has an invalid lane binding at s=${station}`))
        break
      }
      const outermost = section.lanes.filter((candidate) => Math.sign(candidate.id) === Math.sign(lane.id))
        .reduce((maximum, candidate) => Math.max(maximum, Math.abs(candidate.id)), 0)
      if (Math.abs(lane.id) !== outermost) {
        diagnostics.push(error(road.id, 'roadside-feature-lane-not-outermost', `Roadside feature ${feature.id} is not outside the pavement at s=${station}`))
        break
      }
      const sign = feature.side === 'left' ? 1 : -1
      const sectionOffsets = feature.kind === 'ditch'
        ? (() => {
          const crossSection = roadsideDitchCrossSectionAt(road, feature, station)
          return { pavementEdgeT: crossSection.pavementEdgeT, innerT: crossSection.innerTopT, outerT: crossSection.outerTopT }
        })()
        : (() => {
          const crossSection = roadsideRetainingWallCrossSectionAt(road, feature, station)
          return { pavementEdgeT: crossSection.pavementEdgeT, innerT: crossSection.innerFaceT, outerT: crossSection.outerFaceT }
        })()
      if ((sectionOffsets.innerT - sectionOffsets.pavementEdgeT) * sign < -1e-7
        || (sectionOffsets.outerT - sectionOffsets.innerT) * sign <= 0) {
        diagnostics.push(error(road.id, 'roadside-feature-pavement-overlap', `Roadside feature ${feature.id} overlaps the pavement at s=${station}`))
        break
      }
    }
  }
  return diagnostics
}

function error(roadId: string, code: string, message: string): ValidationDiagnostic {
  return { severity: 'error', code, message, roadId }
}
