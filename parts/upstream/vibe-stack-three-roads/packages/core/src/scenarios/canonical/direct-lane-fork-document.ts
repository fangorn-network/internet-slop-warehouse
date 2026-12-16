import { addJunctionIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createDirectLaneForkIntent } from '../../authoring-document/direct-lane-fork-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { solveConnectorCurve } from '../../geometry/connector-curve.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

/** Two adjacent one-way lanes become independently addressable roads without a connector gap. */
export function buildDirectLaneForkDocument(): RoadAuthoringDocument {
  const innerBranch = solveConnectorCurve(
    { x: 0, y: 0, heading: 0, curvature: 0 },
    { x: 65, y: 15, heading: 0.2, curvature: 0 },
    { minRadius: 20 },
  )
  const outerBranch = solveConnectorCurve(
    { x: 0, y: -3.5, heading: 0, curvature: 0 },
    { x: 65, y: -18.5, heading: -0.2, curvature: 0 },
    { minRadius: 20 },
  )
  let document = createRoadAuthoringDocument({
    id: 'canonical-direct-lane-fork',
    name: 'Canonical direct two-lane fork',
  })
  document = addRoadTemplate(document, twoLaneTemplate())
  document = addRoadTemplate(document, singleLaneTemplate())
  document = addRoadStroke(document, {
    id: 'fork-in',
    geometry: [makeLineSegment(0, -80, 0, 0, 80)],
    templateSpans: [{ templateId: 'two-lane-one-way', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'fork-inner',
    geometry: [innerBranch.segment],
    templateSpans: [{ templateId: 'single-lane-one-way', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'fork-outer',
    geometry: [outerBranch.segment],
    templateSpans: [{ templateId: 'single-lane-one-way', s: 0 }],
  })
  return addJunctionIntent(document, createDirectLaneForkIntent({
    id: 'direct-fork',
    name: 'Direct lane fork',
    kind: 'split',
    trunkRoadId: 'fork-in',
    requiredContinuity: 'g1',
    branches: [
      {
        roadId: 'fork-inner',
        roleMappings: [{ trunkRole: 'inner-lane', branchRole: 'single-lane' }],
      },
      {
        roadId: 'fork-outer',
        roleMappings: [{ trunkRole: 'outer-lane', branchRole: 'single-lane' }],
      },
    ],
  }))
}

function twoLaneTemplate(): RoadTemplate {
  return {
    id: 'two-lane-one-way',
    lanes: [
      {
        role: 'inner-lane',
        side: 'right',
        order: 1,
        type: 'driving',
        width: 3.5,
        boundaryMarkings: [
          { id: 'fork-left-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
          { id: 'fork-lane-divider', kind: 'broken', boundary: 'outer', width: 0.12 },
        ],
      },
      {
        role: 'outer-lane',
        side: 'right',
        order: 2,
        type: 'driving',
        width: 3.5,
        boundaryMarkings: [{ id: 'fork-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
    ],
  }
}

function singleLaneTemplate(): RoadTemplate {
  return {
    id: 'single-lane-one-way',
    lanes: [{
      role: 'single-lane',
      side: 'right',
      order: 1,
      type: 'driving',
      width: 3.5,
      boundaryMarkings: [
        { id: 'single-left-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 'single-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    }],
  }
}
