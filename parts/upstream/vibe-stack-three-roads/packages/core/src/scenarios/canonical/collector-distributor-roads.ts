import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  buildT078EntryTransferGeometry,
  buildT078ExitTransferGeometry,
  T078_LAYOUT,
} from './collector-distributor-layout.ts'

export function addT078Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addMainlineRoads(document)
  next = addCollectorRoads(next)
  return addTransferRoads(next)
}

function addMainlineRoads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 'mainline-in',
    geometry: [makeLineSegment(0, 0, 0, 0, T078_LAYOUT.mainlineTerminalRun)],
    templateSpans: [{ templateId: 't078-mainline-base', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'mainline-in', {
    templateId: 't078-mainline-exit',
    s: 90,
    transitionLength: 110,
  })
  next = addRoadStroke(next, {
    id: 'mainline-middle',
    geometry: [makeLineSegment(0, T078_LAYOUT.entryMainlineX, 0, 0, T078_LAYOUT.mainlineMiddleLength)],
    templateSpans: [{ templateId: 't078-mainline-base', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'mainline-out',
    geometry: [makeLineSegment(0, T078_LAYOUT.exitMainlineX, 0, 0, T078_LAYOUT.mainlineTerminalRun)],
    templateSpans: [{ templateId: 't078-mainline-entry', s: 0 }],
  })
  return addRoadTemplateSpan(next, 'mainline-out', {
    templateId: 't078-mainline-base',
    s: 60,
    transitionLength: 110,
  })
}

function addCollectorRoads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 'collector-in',
    geometry: [makeLineSegment(0, 0, -T078_LAYOUT.collectorBaseOffset, 0, T078_LAYOUT.collectorInLength)],
    templateSpans: [{ templateId: 't078-collector-base', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'collector-middle',
    geometry: [makeLineSegment(
      0,
      T078_LAYOUT.entryCollectorX,
      -T078_LAYOUT.collectorWeaveOffset,
      0,
      T078_LAYOUT.collectorWeavingLength,
    )],
    templateSpans: [{ templateId: 't078-collector-weave', s: 0 }],
  })
  return addRoadStroke(next, {
    id: 'collector-out',
    geometry: [makeLineSegment(
      0,
      T078_LAYOUT.exitCollectorX,
      -T078_LAYOUT.collectorBaseOffset,
      0,
      T078_LAYOUT.collectorOutLength,
    )],
    templateSpans: [{ templateId: 't078-collector-base', s: 0 }],
  })
}

function addTransferRoads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 'mainline-to-collector',
    geometry: buildT078EntryTransferGeometry(),
    templateSpans: [{ templateId: 't078-transfer-off-ramp-shouldered', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'mainline-to-collector', {
    templateId: 't078-transfer-on-ramp-terminal',
    s: T078_LAYOUT.entryTransferLength
      - T078_LAYOUT.transferShoulderTransitionStart
      - T078_LAYOUT.transferShoulderTransitionLength,
    transitionLength: T078_LAYOUT.transferShoulderTransitionLength,
  })
  next = addRoadStroke(next, {
    id: 'collector-to-mainline',
    geometry: buildT078ExitTransferGeometry(),
    templateSpans: [{ templateId: 't078-transfer-off-ramp-terminal', s: 0 }],
  })
  return addRoadTemplateSpan(next, 'collector-to-mainline', {
    templateId: 't078-transfer-on-ramp-shouldered',
    s: T078_LAYOUT.transferShoulderTransitionStart,
    transitionLength: T078_LAYOUT.transferShoulderTransitionLength,
  })
}
