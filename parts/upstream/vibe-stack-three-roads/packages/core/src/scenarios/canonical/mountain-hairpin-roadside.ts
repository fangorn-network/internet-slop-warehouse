import { addLaneObjectIntent, addRoadsideFeatureIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T090_LAYOUT } from './mountain-hairpin-layout.ts'

export function addT090Roadside(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadsideFeatureIntent(document, {
    id: 't090-inside-cut-wall',
    name: 'Inside uphill retaining wall',
    kind: 'retaining-wall',
    roadId: 't090-hairpin-road',
    laneRole: 'inside-shoulder',
    sStart: T090_LAYOUT.wallStart,
    sEnd: T090_LAYOUT.wallEnd,
    gap: 0.35,
    thickness: 0.5,
    heightStart: 2.5,
    heightEnd: 4.5,
    face: 'cut',
  })
  const spacing = 4
  const count = Math.floor((T090_LAYOUT.barrierEnd - T090_LAYOUT.barrierStart) / spacing) + 1
  next = addLaneObjectIntent(next, {
    id: 't090-outside-guard-rail',
    roadId: 't090-hairpin-road',
    laneRole: 'outside-shoulder',
    anchor: 'outer',
    inset: 0.15,
    containment: 'lane',
    allowedLaneTypes: ['shoulder'],
    kind: 'guard-rail',
    s: T090_LAYOUT.barrierStart,
    length: 3.9,
    width: 0.2,
    height: 0.75,
    repeat: { count, spacing },
  })
  return next
}
