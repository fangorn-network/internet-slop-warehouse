import {
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadStroke } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { t071MotorwayTemplates } from './t071-motorway-baseline-templates.ts'

export const T071_LAYOUT = {
  length: 520,
  medianHalfWidth: 2,
  eastboundBayStart: 120,
  westboundBayStart: 300,
  bayTransition: 20,
  bayFullWidthLength: 55,
} as const

export function buildT071MotorwayBaselineDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t071-motorway-baseline',
    name: 'T071 Motorway 2x2 with hard shoulders and emergency bays',
  })
  for (const template of t071MotorwayTemplates()) document = addRoadTemplate(document, template)
  for (const stroke of carriagewayStrokes()) document = addRoadStroke(document, stroke)
  document = addMedianBarriers(document)
  return addEmergencyBaySigns(document)
}

function carriagewayStrokes(): RoadStroke[] {
  return [
    {
      id: 't071-eastbound',
      name: 'T071 eastbound carriageway',
      geometry: [makeLineSegment(0, 0, -T071_LAYOUT.medianHalfWidth, 0, T071_LAYOUT.length)],
      templateSpans: bayTemplateSpans(T071_LAYOUT.eastboundBayStart),
      elevation: gentleVerticalProfile(),
    },
    {
      id: 't071-westbound',
      name: 'T071 westbound carriageway',
      geometry: [makeLineSegment(0, T071_LAYOUT.length, T071_LAYOUT.medianHalfWidth, Math.PI, T071_LAYOUT.length)],
      templateSpans: bayTemplateSpans(T071_LAYOUT.westboundBayStart),
      elevation: gentleVerticalProfile(),
    },
  ]
}

function bayTemplateSpans(start: number): RoadStroke['templateSpans'] {
  const fullWidthStart = start + T071_LAYOUT.bayTransition
  const taperOutStart = fullWidthStart + T071_LAYOUT.bayFullWidthLength
  return [
    { templateId: 't071-carriageway', s: 0 },
    { templateId: 't071-emergency-bay', s: start, transitionLength: T071_LAYOUT.bayTransition },
    { templateId: 't071-carriageway', s: taperOutStart, transitionLength: T071_LAYOUT.bayTransition },
  ]
}

function gentleVerticalProfile(): RoadStroke['elevation'] {
  return [
    { s: 0, a: 0, b: 0.004, c: 0, d: 0 },
    { s: 260, a: 1.04, b: 0.004, c: -0.000015384615, d: 0 },
  ]
}

function addMedianBarriers(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const roadId of ['t071-eastbound', 't071-westbound']) {
    next = addLaneObjectIntent(next, {
      id: `${roadId}-median-barrier`, roadId, laneRole: 'left-shoulder', anchor: 'inner',
      kind: 'guard-rail', s: T071_LAYOUT.length / 2, length: T071_LAYOUT.length, width: 0.25,
      containment: 'none',
    })
  }
  return next
}

function addEmergencyBaySigns(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const [roadId, start] of [
    ['t071-eastbound', T071_LAYOUT.eastboundBayStart],
    ['t071-westbound', T071_LAYOUT.westboundBayStart],
  ] as const) {
    next = addLaneObjectIntent(next, {
      id: `${roadId}-emergency-bay-sign`, roadId, laneRole: 'hard-shoulder', anchor: 'outer',
      inset: 0.35, kind: 'traffic-sign', s: start + T071_LAYOUT.bayTransition + 12,
    })
  }
  return next
}
