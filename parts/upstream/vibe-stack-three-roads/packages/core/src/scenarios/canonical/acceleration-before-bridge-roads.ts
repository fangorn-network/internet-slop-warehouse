import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { buildT079RampGeometry, T079_LAYOUT } from './acceleration-before-bridge-layout.ts'

const ELEVATED_PROFILE = [{ s: 0, a: T079_LAYOUT.mainlineElevation, b: 0, c: 0, d: 0 }]

export function addT079Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 'mainline-in',
    name: 'T079 two-lane Motorway approach',
    geometry: [makeLineSegment(0, 0, 0, 0, T079_LAYOUT.mergeX)],
    elevation: ELEVATED_PROFILE,
    templateSpans: [{ templateId: 't079-mainline-bridge', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'on-ramp',
    name: 'T079 on-ramp',
    geometry: buildT079RampGeometry(),
    elevation: ELEVATED_PROFILE,
    templateSpans: [{ templateId: 't079-on-ramp', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'mainline-bridge',
    name: 'T079 acceleration lane taper and bridge',
    geometry: [makeLineSegment(0, T079_LAYOUT.mergeX, 0, 0, T079_LAYOUT.mainlineAfterMergeLength)],
    elevation: ELEVATED_PROFILE,
    templateSpans: [{ templateId: 't079-mainline-acceleration', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'mainline-bridge', {
    templateId: 't079-mainline-bridge',
    s: T079_LAYOUT.accelerationPlateau,
    transitionLength: T079_LAYOUT.taperLength,
  })
  return addRoadStroke(next, {
    id: 'lower-road',
    name: 'T079 road below constrained bridge',
    geometry: [makeLineSegment(
      0,
      T079_LAYOUT.bridgeCrossingX,
      -T079_LAYOUT.lowerRoadHalfLength,
      Math.PI / 2,
      2 * T079_LAYOUT.lowerRoadHalfLength,
    )],
    elevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }],
    templateSpans: [{ templateId: 't079-lower-road', s: 0 }],
  })
}
