import {
  evaluateReferenceLine,
  findLaneSection,
  laneOffsetsAt,
  laneSurfacePointAt,
  type Lane,
  type LaneSection,
  type Road,
  type RoadStroke,
  type RoadTemplate,
  type RoadTemplateLane,
} from '@three-roads/core'
import { roadContactProfile, roadSurfacePointAtOffset } from './road-contact-profile.ts'
import { roadEditorSourcePreset } from './road-editor-source-preset.ts'
import type { RoadEditorLateralRange } from './road-endpoint-snap-anchor-types.ts'
import type { RoadEditorBridgeState, RoadEditorPoint } from './types.ts'

export interface RoadEditorSectionAnchorGeometry {
  lateralRange: RoadEditorLateralRange
  trafficRanges: Readonly<Partial<Record<'left' | 'right', RoadEditorLateralRange>>>
  centerSeparated: boolean
  pointAtOffset: (lateralOffset: number) => RoadEditorPoint
}

export interface RoadEditorReferenceFrame {
  point: RoadEditorPoint
  /** Reference-line tangent angle in editor XZ coordinates. */
  heading: number
}

export function roadEditorSectionAnchorGeometry(
  state: RoadEditorBridgeState,
  stroke: RoadStroke,
  station: number,
): RoadEditorSectionAnchorGeometry | undefined {
  const compiledRoad = compiledRoadForSource(state, stroke.id)
  return compiledRoad
    ? compiledSectionGeometry(compiledRoad, station)
    : sourceSectionGeometry(state, stroke, station)
}

export function roadEditorReferenceFrameAt(
  stroke: RoadStroke,
  station: number,
): RoadEditorReferenceFrame {
  const pose = evaluateReferenceLine({ geometry: stroke.geometry }, station)
  const contact = roadContactProfile(stroke, station)
  return {
    point: { x: pose.x, y: contact.elevation, z: -pose.y },
    heading: -pose.heading,
  }
}

export function isDividedMotorwaySection(
  state: RoadEditorBridgeState,
  sourceId: string,
  geometry: RoadEditorSectionAnchorGeometry,
): boolean {
  return isMotorwaySection(state, sourceId, geometry)
    && geometry.centerSeparated
    && geometry.trafficRanges.left !== undefined
    && geometry.trafficRanges.right !== undefined
}

export function isMotorwaySection(
  state: RoadEditorBridgeState,
  sourceId: string,
  geometry: RoadEditorSectionAnchorGeometry,
): boolean {
  const preset = roadEditorSourcePreset(state, sourceId)
  return preset?.family === 'motorway'
    && (geometry.trafficRanges.left !== undefined || geometry.trafficRanges.right !== undefined)
}

interface CompiledLaneRange {
  lane: Lane
  range: RoadEditorLateralRange
}

function compiledSectionGeometry(
  road: Road,
  station: number,
): RoadEditorSectionAnchorGeometry {
  const section = findLaneSection(road, station)
  const laneRanges = section.lanes
    .filter(({ id }) => id !== 0)
    .map((lane): CompiledLaneRange => ({
      lane,
      range: sortedRange(laneOffsetsAt(section, lane.id, station - section.s)),
    }))
  const offsets = laneRanges.flatMap(({ range }) => [range.minimum, range.maximum])
  return {
    lateralRange: {
      minimum: Math.min(0, ...offsets),
      maximum: Math.max(0, ...offsets),
    },
    trafficRanges: {
      left: compiledTrafficRange(laneRanges, 1),
      right: compiledTrafficRange(laneRanges, -1),
    },
    centerSeparated: compiledCenterIsSeparated(section),
    pointAtOffset: (lateralOffset) => {
      const displayLane = laneRangeAtOffset(laneRanges, lateralOffset).lane
      const point = laneSurfacePointAt(road, section, displayLane, station, lateralOffset)
      return { x: point.x, y: point.z, z: -point.y }
    },
  }
}

function sourceSectionGeometry(
  state: RoadEditorBridgeState,
  stroke: RoadStroke,
  station: number,
): RoadEditorSectionAnchorGeometry | undefined {
  const template = sourceTemplateAt(state, stroke, station)
  if (!template) return undefined
  const laneRanges = templateLaneRanges(template)
  const offsets = laneRanges.flatMap(({ range }) => [range.minimum, range.maximum])
  const pose = evaluateReferenceLine({ geometry: stroke.geometry }, station)
  const contact = roadContactProfile(stroke, station)
  return {
    lateralRange: {
      minimum: Math.min(0, ...offsets),
      maximum: Math.max(0, ...offsets),
    },
    trafficRanges: {
      left: templateTrafficRange(laneRanges, 'left'),
      right: templateTrafficRange(laneRanges, 'right'),
    },
    centerSeparated: templateCenterIsSeparated(template),
    pointAtOffset: (lateralOffset) => {
      const point = roadSurfacePointAtOffset(pose, contact, lateralOffset)
      return { x: point.x, y: point.elevation, z: -point.y }
    },
  }
}

function compiledTrafficRange(
  laneRanges: readonly CompiledLaneRange[],
  sideSign: 1 | -1,
): RoadEditorLateralRange | undefined {
  return combinedRange(laneRanges
    .filter(({ lane }) => Math.sign(lane.id) === sideSign && isTrafficLaneType(lane.type))
    .map(({ range }) => range))
}

function compiledCenterIsSeparated(section: LaneSection): boolean {
  const leftInner = section.lanes.find(({ id }) => id === 1)
  const rightInner = section.lanes.find(({ id }) => id === -1)
  return Boolean(leftInner && rightInner
    && !isTrafficLaneType(leftInner.type)
    && !isTrafficLaneType(rightInner.type))
}

interface TemplateLaneRange {
  lane: RoadTemplateLane
  range: RoadEditorLateralRange
}

function templateLaneRanges(template: RoadTemplate): TemplateLaneRange[] {
  return (['left', 'right'] as const).flatMap((side) => {
    const sign = side === 'left' ? 1 : -1
    let innerOffset = 0
    return template.lanes
      .filter((lane) => lane.side === side)
      .sort((left, right) => left.order - right.order)
      .map((lane) => {
        const outerOffset = innerOffset + lane.width
        const range = sortedRange({ inner: sign * innerOffset, outer: sign * outerOffset })
        innerOffset = outerOffset
        return { lane, range }
      })
  })
}

function templateTrafficRange(
  laneRanges: readonly TemplateLaneRange[],
  side: RoadTemplateLane['side'],
): RoadEditorLateralRange | undefined {
  return combinedRange(laneRanges
    .filter(({ lane }) => lane.side === side && isTrafficLaneType(lane.type))
    .map(({ range }) => range))
}

function templateCenterIsSeparated(template: RoadTemplate): boolean {
  const innerLane = (side: RoadTemplateLane['side']) => template.lanes
    .filter((lane) => lane.side === side)
    .sort((left, right) => left.order - right.order)[0]
  const left = innerLane('left')
  const right = innerLane('right')
  return Boolean(left && right && !isTrafficLaneType(left.type) && !isTrafficLaneType(right.type))
}

function sourceTemplateAt(
  state: RoadEditorBridgeState,
  stroke: RoadStroke,
  station: number,
): RoadTemplate | undefined {
  const span = [...stroke.templateSpans]
    .sort((left, right) => left.s - right.s)
    .filter(({ s }) => s <= station + 1e-7)
    .at(-1)
  return state.session.sourceDocument.templates.find(({ id }) => id === span?.templateId)
}

function combinedRange(
  ranges: readonly RoadEditorLateralRange[],
): RoadEditorLateralRange | undefined {
  if (ranges.length === 0) return undefined
  return {
    minimum: Math.min(...ranges.map(({ minimum }) => minimum)),
    maximum: Math.max(...ranges.map(({ maximum }) => maximum)),
  }
}

function sortedRange(offsets: { inner: number; outer: number }): RoadEditorLateralRange {
  return {
    minimum: Math.min(offsets.inner, offsets.outer),
    maximum: Math.max(offsets.inner, offsets.outer),
  }
}

function laneRangeAtOffset(
  laneRanges: readonly CompiledLaneRange[],
  lateralOffset: number,
): CompiledLaneRange {
  return laneRanges.find(({ range }) =>
    lateralOffset >= range.minimum - 1e-7 && lateralOffset <= range.maximum + 1e-7)
    ?? laneRanges[0]!
}

function isTrafficLaneType(type: Lane['type']): boolean {
  return ['driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'bus'].includes(type)
}

function compiledRoadForSource(state: RoadEditorBridgeState, sourceId: string): Road | undefined {
  if (state.session.dirtySourceIds.includes(sourceId)) return undefined
  const compiledId = state.compilation?.sourceMap.roads[sourceId]
  if (!compiledId) return undefined
  return state.compilation?.network?.roads.find(({ id }) => id === compiledId)
}
