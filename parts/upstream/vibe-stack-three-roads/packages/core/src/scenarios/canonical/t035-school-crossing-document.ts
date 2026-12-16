import {
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeCubicElevationTransition } from '../../geometry/elevation-profile.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  T035_LAYOUT,
  t035SchoolCrossingTemplate,
  t035SchoolStreetTemplate,
} from './t035-school-crossing-templates.ts'

/** T035: a zebra, yield stack, signs, buildouts, and raised table form one school crossing. */
export function buildT035SchoolCrossingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t035-school-crossing-cluster',
    name: 'T035 school crossing cluster',
  })
  document = addRoadTemplate(document, t035SchoolStreetTemplate())
  document = addRoadTemplate(document, t035SchoolCrossingTemplate())
  document = addRoadStroke(document, {
    id: 't035-school-street',
    geometry: [makeLineSegment(0, 0, 0, 0, T035_LAYOUT.roadLength)],
    elevation: raisedTableElevation(),
    templateSpans: [
      { templateId: 't035-school-street', s: 0 },
      {
        templateId: 't035-school-crossing-buildout',
        s: T035_LAYOUT.buildoutStart,
        transitionLength: T035_LAYOUT.buildoutTransition,
      },
      {
        templateId: 't035-school-street',
        s: T035_LAYOUT.buildoutEnd,
        transitionLength: T035_LAYOUT.buildoutTransition,
      },
    ],
  })
  document = addCrossingMarkings(document)
  return addSchoolSigns(document)
}

function addCrossingMarkings(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addLaneMarkingIntent(document, {
    id: 't035-school-zebra',
    roadId: 't035-school-street',
    laneRoles: ['westbound-through', 'eastbound-through'],
    kind: 'zebra',
    sStart: T035_LAYOUT.zebraStart,
    sEnd: T035_LAYOUT.zebraEnd,
  })
  next = addLaneMarkingIntent(next, {
    id: 't035-eastbound-yield-line',
    roadId: 't035-school-street',
    laneRoles: ['eastbound-through'],
    kind: 'yield-line',
    sStart: 46,
    sEnd: 46,
    width: 0.4,
  })
  return addLaneMarkingIntent(next, {
    id: 't035-westbound-yield-line',
    roadId: 't035-school-street',
    laneRoles: ['westbound-through'],
    kind: 'yield-line',
    sStart: 56,
    sEnd: 56,
    width: 0.4,
  })
}

function addSchoolSigns(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const [id, laneRole, s] of [
    ['eastbound', 'south-sidewalk', 38],
    ['westbound', 'north-sidewalk', 64],
  ] as const) {
    next = addLaneObjectIntent(next, {
      id: `t035-${id}-school-crossing-sign`,
      roadId: 't035-school-street',
      laneRole,
      anchor: 'inner',
      inset: 0.4,
      containment: 'lane',
      allowedLaneTypes: ['sidewalk'],
      kind: 'traffic-sign',
      s,
      length: 0.4,
      width: 0.4,
    })
  }
  return next
}

function raisedTableElevation(): RoadAuthoringDocument['strokes'][number]['elevation'] {
  return [
    { s: 0, a: 0, b: 0, c: 0, d: 0 },
    makeCubicElevationTransition({
      s: T035_LAYOUT.tableRampUpStart,
      length: T035_LAYOUT.tablePlateauStart - T035_LAYOUT.tableRampUpStart,
      startElevation: 0,
      endElevation: T035_LAYOUT.tableHeight,
    }),
    { s: T035_LAYOUT.tablePlateauStart, a: T035_LAYOUT.tableHeight, b: 0, c: 0, d: 0 },
    makeCubicElevationTransition({
      s: T035_LAYOUT.tablePlateauEnd,
      length: T035_LAYOUT.tableRampDownEnd - T035_LAYOUT.tablePlateauEnd,
      startElevation: T035_LAYOUT.tableHeight,
      endElevation: 0,
    }),
    { s: T035_LAYOUT.tableRampDownEnd, a: 0, b: 0, c: 0, d: 0 },
  ]
}
