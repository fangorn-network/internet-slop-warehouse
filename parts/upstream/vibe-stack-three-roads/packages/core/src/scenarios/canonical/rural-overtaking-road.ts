import { addLaneMarkingIntent, addRoadStroke } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { buildT086Geometry, T086_LAYOUT } from './rural-overtaking-layout.ts'

export function addT086Road(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 't086-federal-road',
    name: 'T086 alternating rural 2+1 Federal Road',
    geometry: buildT086Geometry(),
    templateSpans: [
      { templateId: 't086-east-passing', s: 0 },
      {
        templateId: 't086-neutral',
        s: T086_LAYOUT.eastPassingEnd,
        transitionLength: T086_LAYOUT.eastPassingTaper,
      },
      {
        templateId: 't086-west-passing',
        s: T086_LAYOUT.westPassingTaperStart,
        transitionLength: T086_LAYOUT.westPassingTaper,
      },
    ],
  })
  for (const [id, role, station] of [
    ['t086-east-passing-arrow', 'eastbound-passing', 150],
    ['t086-west-passing-arrow', 'westbound-passing', 850],
  ] as const) {
    next = addLaneMarkingIntent(next, {
      id,
      roadId: 't086-federal-road',
      laneRole: role,
      kind: 'arrow',
      arrow: 'straight',
      s: station,
    })
  }
  for (const role of ['westbound-passing', 'eastbound-passing']) {
    next = addLaneMarkingIntent(next, {
      id: `t086-neutral-${role}-separator`,
      roadId: 't086-federal-road',
      laneRole: role,
      kind: 'solid',
      boundary: 'outer',
      sStart: T086_LAYOUT.neutralStart,
      sEnd: T086_LAYOUT.westPassingTaperStart,
      width: 0.18,
      laneChange: 'none',
      color: 'white',
      application: 'replace-base',
    })
  }
  for (const [id, role, sStart, sEnd] of [
    ['t086-east-passing-closure', 'eastbound-passing', T086_LAYOUT.eastPassingEnd, T086_LAYOUT.neutralStart],
    ['t086-west-passing-closure', 'westbound-passing', T086_LAYOUT.westPassingTaperStart, T086_LAYOUT.westPassingStart],
  ] as const) {
    next = addLaneMarkingIntent(next, {
      id,
      roadId: 't086-federal-road',
      laneRoles: [role],
      kind: 'hatched-area',
      sStart,
      sEnd,
      width: 0.15,
      color: 'white',
    })
  }
  return next
}
