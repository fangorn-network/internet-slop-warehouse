import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { solveConnectorCurve } from '../../geometry/connector-curve.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

/** Flat entry and exit branches attached to an uninterrupted priority road. */
export function buildVirtualDrivewayDocument(): RoadAuthoringDocument {
  const entry = solveConnectorCurve(
    { x: -50, y: -18, heading: 0.25, curvature: 0 },
    { x: -20, y: 0, heading: 0, curvature: 0 },
    { minRadius: 6 },
  )
  const exit = solveConnectorCurve(
    { x: 0, y: 0, heading: 0, curvature: 0 },
    { x: 35, y: -18, heading: -0.25, curvature: 0 },
    { minRadius: 6 },
  )
  let document = createRoadAuthoringDocument({
    id: 'canonical-virtual-driveway',
    name: 'Canonical virtual driveway junction',
  })
  document = addRoadTemplate(document, mainRoadTemplate())
  document = addRoadTemplate(document, branchTemplate())
  document = addRoadStroke(document, {
    id: 'main-road',
    geometry: [makeLineSegment(0, -80, 0, 0, 160)],
    templateSpans: [{ templateId: 'virtual-main-road', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'driveway-entry',
    geometry: [entry.segment],
    templateSpans: [{ templateId: 'virtual-branch', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'driveway-exit',
    geometry: [exit.segment],
    templateSpans: [{ templateId: 'virtual-branch', s: 0 }],
  })
  document = addJunctionIntent(document, {
    id: 'virtual-driveway',
    name: 'Virtual driveway entry and exit',
    kind: 'virtual',
    virtualRange: {
      mainRoadId: 'main-road',
      sStart: 60,
      sEnd: 80,
      orientation: 'forward',
    },
    ports: [
      { id: 'main-entry-contact', roadId: 'main-road', contactPoint: 'end', s: 60 },
      { id: 'main-exit-contact', roadId: 'main-road', contactPoint: 'end', s: 80 },
      { id: 'entry-end', roadId: 'driveway-entry', contactPoint: 'end' },
      { id: 'exit-start', roadId: 'driveway-exit', contactPoint: 'start' },
    ],
    maneuvers: [
      {
        id: 'entry-to-main',
        fromRoadId: 'driveway-entry',
        fromPortId: 'entry-end',
        fromLaneRole: 'branch-lane',
        toRoadId: 'main-road',
        toPortId: 'main-entry-contact',
        toLaneRole: 'eastbound',
      },
      {
        id: 'main-to-exit',
        fromRoadId: 'main-road',
        fromPortId: 'main-exit-contact',
        fromLaneRole: 'eastbound',
        toRoadId: 'driveway-exit',
        toPortId: 'exit-start',
        toLaneRole: 'branch-lane',
      },
    ],
    trafficStreams: [
      {
        id: 'main-entry-through',
        roadId: 'main-road',
        portId: 'main-entry-contact',
        laneRole: 'eastbound',
        movement: 'through',
        contactGroupId: 'entry-contact',
      },
      {
        id: 'driveway-entry-stream',
        roadId: 'driveway-entry',
        portId: 'entry-end',
        laneRole: 'branch-lane',
        movement: 'entering',
        contactGroupId: 'entry-contact',
      },
      {
        id: 'main-exit-through',
        roadId: 'main-road',
        portId: 'main-exit-contact',
        laneRole: 'eastbound',
        movement: 'through',
        contactGroupId: 'exit-contact',
      },
      {
        id: 'driveway-exit-stream',
        roadId: 'driveway-exit',
        portId: 'exit-start',
        laneRole: 'branch-lane',
        movement: 'leaving',
        contactGroupId: 'exit-contact',
      },
    ],
    control: {
      kind: 'priority',
      priorityPortIds: ['main-entry-contact', 'main-exit-contact'],
      minorControl: 'yield',
    },
  })
  for (const marking of branchMarkings(entry.length, exit.length)) {
    document = addLaneMarkingIntent(document, marking)
  }
  return document
}

function mainRoadTemplate(): RoadTemplate {
  return {
    id: 'virtual-main-road',
    lanes: [
      { role: 'westbound', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'virtual-center-left', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: 0.75, boundaryMarkings: [{ id: 'virtual-left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'virtual-center-right', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-shoulder', side: 'right', order: 2, type: 'shoulder', width: 0.75, boundaryMarkings: [{ id: 'virtual-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function branchTemplate(): RoadTemplate {
  return {
    id: 'virtual-branch',
    lanes: [{
      role: 'branch-lane',
      side: 'right',
      order: 1,
      type: 'driving',
      width: 3.25,
      access: ['car', 'emergency'],
    }],
  }
}

function branchMarkings(
  entryLength: number,
  exitLength: number,
): NonNullable<RoadAuthoringDocument['markings']> {
  const mergeClearance = 10
  return [
    { id: 'entry-left-edge', roadId: 'driveway-entry', laneRole: 'branch-lane', kind: 'edge', boundary: 'inner', sStart: 0, sEnd: entryLength - mergeClearance, width: 0.12 },
    { id: 'entry-right-edge', roadId: 'driveway-entry', laneRole: 'branch-lane', kind: 'edge', boundary: 'outer', sStart: 0, sEnd: entryLength - mergeClearance, width: 0.12 },
    { id: 'exit-left-edge', roadId: 'driveway-exit', laneRole: 'branch-lane', kind: 'edge', boundary: 'inner', sStart: mergeClearance, sEnd: exitLength, width: 0.12 },
    { id: 'exit-right-edge', roadId: 'driveway-exit', laneRole: 'branch-lane', kind: 'edge', boundary: 'outer', sStart: mergeClearance, sEnd: exitLength, width: 0.12 },
  ]
}
