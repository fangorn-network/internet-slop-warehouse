import { addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeArcSegment } from '../../geometry/reference-line.ts'

export const T096_CURB_HEIGHT = 0.12

/** T096: raised cycle paths and sidewalks share one level beyond explicit curb-ramp bands. */
export function buildSidewalkLevelBikeDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t096-sidewalk-level-bike',
    name: 'T096 sidewalk-level bike path',
  })
  document = addRoadTemplate(document, t096Template())
  return addRoadStroke(document, {
    id: 't096-urban-road',
    geometry: [makeArcSegment(0, 0, 0, 0, 180, 1 / 1_000)],
    templateSpans: [{ templateId: 't096-raised-cycle-profile', s: 0 }],
  })
}

function t096Template(): RoadTemplate {
  return {
    id: 't096-raised-cycle-profile',
    lanes: [...side('left'), ...side('right')],
  }
}

function side(laneSide: 'left' | 'right'): RoadTemplate['lanes'] {
  return [
    {
      role: `${laneSide}-driving`, side: laneSide, order: 1, type: 'driving', width: 3.25,
      access: ['car', 'bus', 'emergency'],
    },
    {
      role: `${laneSide}-curb-ramp`, side: laneSide, order: 2, type: 'border', width: 0.2,
      heights: [{ sOffset: 0, inner: 0, outer: T096_CURB_HEIGHT }],
      boundaryMarkings: [{ id: `t096-${laneSide}-curb`, kind: 'curb', boundary: 'outer', width: 0.18, laneChange: 'none' }],
    },
    {
      role: `${laneSide}-bike`, side: laneSide, order: 3, type: 'biking', width: 2,
      level: true, access: ['bicycle'],
      heights: [{ sOffset: 0, inner: T096_CURB_HEIGHT, outer: T096_CURB_HEIGHT }],
    },
    {
      role: `${laneSide}-sidewalk`, side: laneSide, order: 4, type: 'sidewalk', width: 2.2,
      direction: 'both', level: true, access: ['pedestrian'],
      heights: [{ sOffset: 0, inner: T096_CURB_HEIGHT, outer: T096_CURB_HEIGHT }],
    },
  ]
}
