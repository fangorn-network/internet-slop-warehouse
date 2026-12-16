import { addJunctionIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { JunctionIntent, RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T050_CARRIAGEWAY_SEPARATION = 20
export const T050_MEDIAN_LINK_LENGTH = 6
export const T050_MEDIAN_ISLAND_HEIGHT = 0.18

const PORTAL_GAP = 7
const OUTER_EXTENT = 90

/** T050: a side road crosses two independent one-way carriageways through a protected median gap. */
export function buildT050ProtectedMedianCrossingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t050-protected-median-crossing',
    name: 'T050 protected crossing through divided arterial median',
  })
  for (const template of [oneWayTemplate('t050-eastbound-template', 'eastbound'), oneWayTemplate('t050-westbound-template', 'westbound'), sideRoadTemplate()]) {
    document = addRoadTemplate(document, template)
  }
  for (const stroke of roadStrokes()) document = addRoadStroke(document, stroke)
  document = addJunctionIntent(document, southernCarriagewayJunction())
  return addJunctionIntent(document, northernCarriagewayJunction())
}

function roadStrokes(): RoadAuthoringDocument['strokes'] {
  const halfSeparation = T050_CARRIAGEWAY_SEPARATION / 2
  return [
    line('t050-eastbound-west', -OUTER_EXTENT, -halfSeparation, 0, OUTER_EXTENT - PORTAL_GAP, 't050-eastbound-template'),
    line('t050-eastbound-east', PORTAL_GAP, -halfSeparation, 0, OUTER_EXTENT - PORTAL_GAP, 't050-eastbound-template'),
    line('t050-westbound-east', OUTER_EXTENT, halfSeparation, Math.PI, OUTER_EXTENT - PORTAL_GAP, 't050-westbound-template'),
    line('t050-westbound-west', -PORTAL_GAP, halfSeparation, Math.PI, OUTER_EXTENT - PORTAL_GAP, 't050-westbound-template'),
    line('t050-side-south', 0, -OUTER_EXTENT, Math.PI / 2, OUTER_EXTENT - 17, 't050-side-road-template'),
    line('t050-median-link', 0, -3, Math.PI / 2, T050_MEDIAN_LINK_LENGTH, 't050-side-road-template'),
    line('t050-side-north', 0, 17, Math.PI / 2, OUTER_EXTENT - 17, 't050-side-road-template'),
  ]
}

function line(
  id: string,
  x: number,
  y: number,
  heading: number,
  length: number,
  templateId: string,
): RoadAuthoringDocument['strokes'][number] {
  return { id, geometry: [makeLineSegment(0, x, y, heading, length)], templateSpans: [{ templateId, s: 0 }] }
}

function southernCarriagewayJunction(): JunctionIntent {
  const junction = createLaneMappedJunctionIntent({
    id: 't050-south-carriageway-junction',
    approaches: [
      { key: 'main-in', roadId: 't050-eastbound-west', contactPoint: 'end' },
      { key: 'main-out', roadId: 't050-eastbound-east', contactPoint: 'start' },
      { key: 'side', roadId: 't050-side-south', contactPoint: 'end' },
      { key: 'median', roadId: 't050-median-link', contactPoint: 'start' },
    ],
    movements: southernMovements(),
    control: { kind: 'priority', priorityPortIds: ['main-in', 'main-out'], minorControl: 'yield' },
  })
  junction.surfacePolygon = [
    { x: -9, y: -16 }, { x: 9, y: -16 }, { x: 9, y: -3 }, { x: -9, y: -3 },
  ]
  junction.surfaceLaneType = 'driving'
  junction.objects = medianIslands()
  return junction
}

function northernCarriagewayJunction(): JunctionIntent {
  const junction = createLaneMappedJunctionIntent({
    id: 't050-north-carriageway-junction',
    approaches: [
      { key: 'main-in', roadId: 't050-westbound-east', contactPoint: 'end' },
      { key: 'main-out', roadId: 't050-westbound-west', contactPoint: 'start' },
      { key: 'median', roadId: 't050-median-link', contactPoint: 'end' },
      { key: 'side', roadId: 't050-side-north', contactPoint: 'start' },
    ],
    movements: northernMovements(),
    control: { kind: 'priority', priorityPortIds: ['main-in', 'main-out'], minorControl: 'yield' },
  })
  junction.surfacePolygon = [
    { x: -9, y: 3 }, { x: 9, y: 3 }, { x: 9, y: 16 }, { x: -9, y: 16 },
  ]
  junction.surfaceLaneType = 'driving'
  return junction
}

function southernMovements(): LaneMappedJunctionMovement[] {
  return [
    move('eastbound-through', 'main-in', 'eastbound', 'main-out', 'eastbound', 'g2'),
    move('eastbound-to-south', 'main-in', 'eastbound', 'side', 'southbound', 'g1'),
    move('eastbound-to-median', 'main-in', 'eastbound', 'median', 'northbound', 'g1'),
    move('south-to-eastbound', 'side', 'northbound', 'main-out', 'eastbound', 'g1'),
    move('south-to-median', 'side', 'northbound', 'median', 'northbound', 'g2'),
    move('median-to-eastbound', 'median', 'southbound', 'main-out', 'eastbound', 'g1'),
    move('median-to-south', 'median', 'southbound', 'side', 'southbound', 'g2'),
  ]
}

function northernMovements(): LaneMappedJunctionMovement[] {
  return [
    move('westbound-through', 'main-in', 'westbound', 'main-out', 'westbound', 'g2'),
    move('westbound-to-north', 'main-in', 'westbound', 'side', 'northbound', 'g1'),
    move('westbound-to-median', 'main-in', 'westbound', 'median', 'southbound', 'g1'),
    move('median-to-westbound', 'median', 'northbound', 'main-out', 'westbound', 'g1'),
    move('median-to-north', 'median', 'northbound', 'side', 'northbound', 'g2'),
    move('north-to-westbound', 'side', 'southbound', 'main-out', 'westbound', 'g1'),
    move('north-to-median', 'side', 'southbound', 'median', 'southbound', 'g2'),
  ]
}

function move(
  id: string,
  fromApproachKey: string,
  fromLaneRole: string,
  toApproachKey: string,
  toLaneRole: string,
  requiredContinuity: 'g1' | 'g2',
): LaneMappedJunctionMovement {
  return { id, fromApproachKey, fromLaneRole, toApproachKey, toLaneRole, requiredContinuity, minimumRadius: requiredContinuity === 'g2' ? 10 : 5 }
}

function medianIslands(): NonNullable<JunctionIntent['objects']> {
  return [
    {
      id: 't050-west-median-island', kind: 'island', height: T050_MEDIAN_ISLAND_HEIGHT,
      polygon: [{ x: -45, y: -2.5 }, { x: -4.5, y: -2.5 }, { x: -4.5, y: 2.5 }, { x: -45, y: 2.5 }],
    },
    {
      id: 't050-east-median-island', kind: 'island', height: T050_MEDIAN_ISLAND_HEIGHT,
      polygon: [{ x: 4.5, y: -2.5 }, { x: 45, y: -2.5 }, { x: 45, y: 2.5 }, { x: 4.5, y: 2.5 }],
    },
  ]
}

function oneWayTemplate(id: string, role: string): RoadTemplate {
  return {
    id,
    designLimits: { designSpeedKph: 70, minimumHorizontalRadius: 10, maximumGrade: 0.07 },
    lanes: [{
      role, side: 'right', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: `${id}-inner`, kind: 'edge', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: `${id}-outer`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    }],
  }
}

function sideRoadTemplate(): RoadTemplate {
  return {
    id: 't050-side-road-template',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 5, maximumGrade: 0.08 },
    lanes: [
      { role: 'southbound', side: 'left', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
      { role: 'northbound', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    ],
  }
}
