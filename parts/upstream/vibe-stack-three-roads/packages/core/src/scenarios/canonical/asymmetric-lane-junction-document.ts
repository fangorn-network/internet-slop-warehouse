import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import { addJunctionLaneContinuations } from '../../authoring-document/junction-lane-continuations.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const PORTAL_RADIUS = 22
const APPROACH_LENGTH = 82

/** T047: explicit lane matching where three approach lanes feed two departure lanes. */
export function buildAsymmetricLaneJunctionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t047-asymmetric-lane-junction',
    name: 'T047 asymmetric lane-count junction',
  })
  document = addRoadTemplate(document, mainApproachTemplate())
  document = addRoadTemplate(document, sideApproachTemplate())
  for (const [key, angle, templateId] of approachSpecs()) {
    document = addRoadStroke(document, radialApproach(key, angle, templateId))
  }
  let junction = createLaneMappedJunctionIntent({
    id: 't047-junction',
    name: 'T047 lane-mapped priority junction',
    approaches: approachSpecs().map(([key]) => ({ key, roadId: key, contactPoint: 'end' })),
    movements: laneMovements(),
    control: {
      kind: 'priority',
      priorityPortIds: ['west', 'east'],
      minorControl: 'yield',
    },
  })
  junction = addJunctionLaneContinuations(junction, cornerContinuations())
  document = addJunctionIntent(document, junction)
  for (const marking of approachMarkings()) document = addLaneMarkingIntent(document, marking)
  return document
}

function cornerContinuations() {
  const ordered = ['east', 'north', 'west', 'south']
  return ordered.flatMap((fromPortId, index) => {
    const toPortId = ordered[(index + 1) % ordered.length]
    return [
      { id: `${fromPortId}-${toPortId}-sidewalk`, fromPortId, fromLaneRole: 'right-sidewalk', toPortId, toLaneRole: 'left-sidewalk' },
      { id: `${fromPortId}-${toPortId}-curb`, fromPortId, fromLaneRole: 'right-curb', toPortId, toLaneRole: 'left-curb' },
    ]
  })
}

function approachSpecs(): Array<[string, number, string]> {
  return [
    ['west', Math.PI, 't047-main-approach'],
    ['east', 0, 't047-main-approach'],
    ['north', Math.PI / 2, 't047-side-approach'],
    ['south', Math.PI * 3 / 2, 't047-side-approach'],
  ]
}

function radialApproach(
  key: string,
  angle: number,
  templateId: string,
): RoadAuthoringDocument['strokes'][number] {
  const outerRadius = PORTAL_RADIUS + APPROACH_LENGTH
  return {
    id: key,
    name: `T047 ${key} approach`,
    geometry: [makeLineSegment(
      0,
      Math.cos(angle) * outerRadius,
      Math.sin(angle) * outerRadius,
      angle + Math.PI,
      APPROACH_LENGTH,
    )],
    templateSpans: [{ templateId, s: 0 }],
  }
}

function laneMovements(): LaneMappedJunctionMovement[] {
  return [
    movement('west', 'inbound-left-through', 'north', 'outbound'),
    movement('west', 'inbound-left-through', 'east', 'outbound-inner'),
    movement('west', 'inbound-through', 'east', 'outbound-outer'),
    movement('west', 'inbound-right', 'south', 'outbound'),
    movement('east', 'inbound-left-through', 'south', 'outbound'),
    movement('east', 'inbound-left-through', 'west', 'outbound-inner'),
    movement('east', 'inbound-through', 'west', 'outbound-outer'),
    movement('east', 'inbound-right', 'north', 'outbound'),
    movement('north', 'inbound', 'east', 'outbound-inner'),
    movement('north', 'inbound', 'south', 'outbound'),
    movement('north', 'inbound', 'west', 'outbound-inner'),
    movement('south', 'inbound', 'west', 'outbound-inner'),
    movement('south', 'inbound', 'north', 'outbound'),
    movement('south', 'inbound', 'east', 'outbound-inner'),
  ]
}

function movement(
  fromApproachKey: string,
  fromLaneRole: string,
  toApproachKey: string,
  toLaneRole: string,
): LaneMappedJunctionMovement {
  return { fromApproachKey, fromLaneRole, toApproachKey, toLaneRole }
}

function approachMarkings(): NonNullable<RoadAuthoringDocument['markings']> {
  return [
    ...['west', 'east'].flatMap((roadId) => [
      { id: `${roadId}-left-through-arrow`, roadId, laneRole: 'inbound-left-through', kind: 'arrow' as const, arrow: 'straight-left' as const, s: 65 },
      { id: `${roadId}-through-arrow`, roadId, laneRole: 'inbound-through', kind: 'arrow' as const, arrow: 'straight' as const, s: 65 },
      { id: `${roadId}-right-arrow`, roadId, laneRole: 'inbound-right', kind: 'arrow' as const, arrow: 'right' as const, s: 65 },
    ]),
    ...['north', 'south'].flatMap((roadId) => [
      { id: `${roadId}-all-turns-arrow`, roadId, laneRole: 'inbound', kind: 'arrow' as const, arrow: 'straight-left-right' as const, s: 66 },
      { id: `${roadId}-yield-line`, roadId, laneRoles: ['inbound'], kind: 'yield-line' as const, sStart: 79.5, sEnd: 80, width: 0.45 },
    ]),
  ]
}

function mainApproachTemplate(): RoadTemplate {
  return {
    id: 't047-main-approach',
    name: 'T047 three-in two-out arterial approach',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 8, maximumGrade: 0.08 },
    lanes: [
      lane('outbound-inner', 'left', 1, 3.25, [mark('center-left', 'inner', 'broken'), mark('outbound-divider', 'outer', 'broken')]),
      lane('outbound-outer', 'left', 2, 3.25, [mark('outbound-edge', 'outer', 'edge')]),
      lane('left-curb', 'left', 3, 0.2, [mark('left-curb-edge', 'outer', 'curb')], 'border', curbLaneOptions()),
      lane('left-sidewalk', 'left', 4, 2.1, [], 'sidewalk', sidewalkLaneOptions()),
      lane('inbound-left-through', 'right', 1, 3.25, [mark('center-right', 'inner', 'broken'), mark('inbound-inner-divider', 'outer', 'broken')]),
      lane('inbound-through', 'right', 2, 3.25, [mark('inbound-outer-divider', 'outer', 'broken')]),
      lane('inbound-right', 'right', 3, 3.25, [mark('inbound-edge', 'outer', 'edge')]),
      lane('right-curb', 'right', 4, 0.2, [mark('right-curb-edge', 'outer', 'curb')], 'border', curbLaneOptions()),
      lane('right-sidewalk', 'right', 5, 2.1, [], 'sidewalk', sidewalkLaneOptions()),
    ],
  }
}

function sideApproachTemplate(): RoadTemplate {
  return {
    id: 't047-side-approach',
    name: 'T047 single-lane side approach',
    designLimits: { designSpeedKph: 30, minimumHorizontalRadius: 6, maximumGrade: 0.1 },
    lanes: [
      lane('outbound', 'left', 1, 3.1, [mark('side-center-left', 'inner', 'broken')]),
      lane('left-curb', 'left', 2, 0.2, [mark('side-left-curb', 'outer', 'curb')], 'border', curbLaneOptions()),
      lane('left-sidewalk', 'left', 3, 2, [], 'sidewalk', sidewalkLaneOptions()),
      lane('inbound', 'right', 1, 3.1, [mark('side-center-right', 'inner', 'broken')]),
      lane('right-curb', 'right', 2, 0.2, [mark('side-right-curb', 'outer', 'curb')], 'border', curbLaneOptions()),
      lane('right-sidewalk', 'right', 3, 2, [], 'sidewalk', sidewalkLaneOptions()),
    ],
  }
}

function lane(
  role: string,
  side: 'left' | 'right',
  order: number,
  width: number,
  boundaryMarkings: NonNullable<RoadTemplate['lanes'][number]['boundaryMarkings']>,
  type: RoadTemplate['lanes'][number]['type'] = 'driving',
  options: Pick<RoadTemplate['lanes'][number], 'direction' | 'level' | 'heights' | 'access'> = {},
): RoadTemplate['lanes'][number] {
  return { role, side, order, type, width, boundaryMarkings, ...options }
}

function curbLaneOptions(): Pick<RoadTemplate['lanes'][number], 'direction' | 'level' | 'heights'> {
  return {
    direction: 'both',
    level: true,
    heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
  }
}

function sidewalkLaneOptions(): Pick<RoadTemplate['lanes'][number], 'direction' | 'level' | 'heights' | 'access'> {
  return {
    direction: 'both',
    level: true,
    heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
    access: ['pedestrian'],
  }
}

function mark(
  id: string,
  boundary: 'inner' | 'outer',
  kind: 'broken' | 'edge' | 'curb',
): NonNullable<RoadTemplate['lanes'][number]['boundaryMarkings']>[number] {
  return { id, boundary, kind, width: kind === 'curb' ? 0.14 : 0.12 }
}
