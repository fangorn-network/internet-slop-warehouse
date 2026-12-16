import type { UrbanCrossSectionRecipe } from '@three-roads/core'
import type { RoadEditorDrawIntent, RoadEditorPoint } from './types.ts'

type UrbanCrossSectionBand = NonNullable<UrbanCrossSectionRecipe['bands']>[number]

/** Removes reactive proxies from editor input before it enters the command kernel. */
export function roadEditorDrawIntentValue(intent: RoadEditorDrawIntent): RoadEditorDrawIntent {
  return {
    ...(intent.id !== undefined ? { id: String(intent.id) } : {}),
    presetId: String(intent.presetId),
    ...(intent.earthworkPolicy ? { earthworkPolicy: intent.earthworkPolicy } : {}),
    start: pointValue(intent.start),
    end: pointValue(intent.end),
    ...(intent.bend ? { bend: pointValue(intent.bend) } : {}),
    ...(intent.turn ? {
      turn: {
        radius: Number(intent.turn.radius),
        transitionLength: Number(intent.turn.transitionLength),
        sidePoint: pointValue(intent.turn.sidePoint),
      },
    } : {}),
    ...(intent.crossSection ? { crossSection: crossSectionValue(intent.crossSection) } : {}),
  }
}

function pointValue(point: RoadEditorPoint): RoadEditorPoint {
  return { x: Number(point.x), y: Number(point.y), z: Number(point.z) }
}

function crossSectionValue(recipe: UrbanCrossSectionRecipe): UrbanCrossSectionRecipe {
  return {
    forwardLanes: Number(recipe.forwardLanes),
    oppositeLanes: Number(recipe.oppositeLanes),
    ...(recipe.drivingLaneWidth !== undefined ? { drivingLaneWidth: Number(recipe.drivingLaneWidth) } : {}),
    ...(recipe.median !== undefined ? {
      median: typeof recipe.median === 'boolean'
        ? recipe.median
        : { width: Number(recipe.median.width) },
    } : {}),
    ...(recipe.cycle ? { cycle: sideValues(recipe.cycle) } : {}),
    ...(recipe.parking ? { parking: sideValues(recipe.parking) } : {}),
    ...(recipe.busLanes ? { busLanes: sideValues(recipe.busLanes) } : {}),
    ...(recipe.tram !== undefined ? { tram: recipe.tram } : {}),
    ...(recipe.shoulders ? { shoulders: sideValues(recipe.shoulders) } : {}),
    ...(recipe.sidewalks ? { sidewalks: sideValues(recipe.sidewalks) } : {}),
    ...(recipe.bands ? { bands: recipe.bands.map(bandValue) } : {}),
  }
}

function sideValues<T>(sides: { forward?: T; opposite?: T }): { forward?: T; opposite?: T } {
  return {
    ...(sides.forward !== undefined ? { forward: sides.forward } : {}),
    ...(sides.opposite !== undefined ? { opposite: sides.opposite } : {}),
  }
}

function bandValue(band: UrbanCrossSectionBand): UrbanCrossSectionBand {
  return {
    id: String(band.id),
    kind: band.kind,
    ...(band.role !== undefined ? { role: String(band.role) } : {}),
    ...(band.laneType !== undefined ? { laneType: band.laneType } : {}),
    ...(band.surface !== undefined ? { surface: band.surface } : {}),
    ...(band.verticalEdges !== undefined ? { verticalEdges: band.verticalEdges } : {}),
    side: band.side,
    order: Number(band.order),
    width: Number(band.width),
    direction: band.direction,
    ...(band.level !== undefined ? { level: Boolean(band.level) } : {}),
    ...(band.heights ? {
      heights: band.heights.map((height) => ({
        sOffset: Number(height.sOffset),
        inner: Number(height.inner),
        outer: Number(height.outer),
      })),
    } : {}),
    ...(band.access ? { access: band.access.map((participant) => participant) } : {}),
    ...(band.priorityParticipants ? {
      priorityParticipants: band.priorityParticipants.map((participant) => participant),
    } : {}),
    ...(band.boundaryMarkings ? {
      boundaryMarkings: band.boundaryMarkings.map((marking) => ({
        id: String(marking.id),
        kind: marking.kind,
        ...(marking.color !== undefined ? { color: marking.color } : {}),
        ...(marking.width !== undefined ? { width: Number(marking.width) } : {}),
        ...(marking.boundary !== undefined ? { boundary: marking.boundary } : {}),
        ...(marking.sStart !== undefined ? { sStart: Number(marking.sStart) } : {}),
        ...(marking.sEnd !== undefined ? { sEnd: Number(marking.sEnd) } : {}),
        ...(marking.laneChange !== undefined ? { laneChange: marking.laneChange } : {}),
        ...(marking.operational ? {
          operational: {
            planId: String(marking.operational.planId),
            phaseId: String(marking.operational.phaseId),
            sourceId: String(marking.operational.sourceId),
          },
        } : {}),
      })),
    } : {}),
    ...(band.curb ? {
      curb: {
        width: Number(band.curb.width),
        height: Number(band.curb.height),
        ...(band.curb.role !== undefined ? { role: String(band.curb.role) } : {}),
      },
    } : {}),
    ...(band.raised !== undefined ? { raised: Boolean(band.raised) } : {}),
    ...(band.markings ? {
      markings: {
        ...(band.markings.inner !== undefined ? { inner: band.markings.inner } : {}),
        ...(band.markings.outer !== undefined ? { outer: band.markings.outer } : {}),
      },
    } : {}),
  }
}
