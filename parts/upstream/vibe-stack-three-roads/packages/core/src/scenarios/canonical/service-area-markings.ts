import { addLaneMarkingIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T081_LAYOUT } from './service-area-layout.ts'

export function addT081Markings(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addBoundary(document, 't081-approach-edge', 'mainline-in', 'outer-through', 'edge', 0, 20, 'none')
  next = addBoundary(next, 't081-deceleration-divider', 'mainline-in', 'outer-through', 'broken', 20, 300, 'both')
  next = addBoundary(next, 't081-acceleration-divider', 'mainline-out', 'outer-through', 'broken', 0, 230, 'both')
  next = addBoundary(next, 't081-departure-edge', 'mainline-out', 'outer-through', 'edge', 230, 300, 'none')
  for (const s of [200, 260, 290]) {
    next = addLaneMarkingIntent(next, {
      id: `t081-service-exit-${s}`, roadId: 'mainline-in', laneRole: 'deceleration-lane',
      kind: 'arrow', arrow: 'right', s,
    })
  }
  for (const s of [60, 130, 200]) {
    next = addLaneMarkingIntent(next, {
      id: `t081-service-merge-${s}`, roadId: 'mainline-out', laneRole: 'acceleration-lane',
      kind: 'arrow', arrow: 'merge-left', s,
    })
  }
  for (const s of [20, 240]) {
    next = addLaneMarkingIntent(next, {
      id: `t081-service-straight-${s}`, roadId: 'service-road', laneRole: 'service-lane',
      kind: 'arrow', arrow: 'straight', s,
    })
  }
  for (const [id, sStart, sEnd] of [
    ['t081-entry-gore-hatching', 60, 290],
    ['t081-exit-gore-hatching', 410, 640],
  ] as const) {
    next = addLaneMarkingIntent(next, {
      id,
      roadId: 'mainline-middle',
      laneRoles: ['right-shoulder'],
      kind: 'hatched-area',
      sStart,
      sEnd,
    })
  }
  return next
}

function addBoundary(
  document: RoadAuthoringDocument,
  id: string,
  roadId: string,
  laneRole: string,
  kind: 'broken' | 'edge',
  sStart: number,
  sEnd: number,
  laneChange: 'both' | 'none',
): RoadAuthoringDocument {
  return addLaneMarkingIntent(document, {
    id, roadId, laneRole, kind, boundary: 'outer', sStart, sEnd,
    width: kind === 'edge' ? 0.2 : 0.15,
    laneChange,
  })
}
