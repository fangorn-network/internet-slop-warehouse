import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { DesignAlignmentElement } from '../../../design-authoring/alignment-types.ts'

export const MOTORWAY_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  minimumLaneCenterRadius: 720,
  minimumSpiralLength: 50,
  minimumTaperLength: 80,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
} as const

export function motorwayTemplate(id: string, laneRoles: string[] = ['inner-through', 'outer-through']): RoadTemplate {
  return {
    id,
    name: id,
    designLimits: MOTORWAY_LIMITS,
    lanes: [
      lane('left-shoulder', 1, 'shoulder', 0.75, 'edge'),
      ...laneRoles.map((role, index) => lane(role, index + 2, 'driving', 3.75, 'broken')),
      lane('right-shoulder', laneRoles.length + 2, 'shoulder', 3, 'edge'),
    ],
  }
}

export function terminalMainlineTemplate(id: string, auxiliaryRole: string, auxiliaryType: 'entry' | 'exit'): RoadTemplate {
  return motorwayTemplate(id, ['inner-through', 'outer-through', auxiliaryRole]).lanes.reduce<RoadTemplate>((template, candidate) => {
    template.lanes.push(candidate.role === auxiliaryRole ? { ...candidate, type: auxiliaryType } : candidate)
    return template
  }, { id, name: id, designLimits: MOTORWAY_LIMITS, lanes: [] })
}

export function rampTemplate(id: string, role = 'ramp-lane'): RoadTemplate {
  return {
    id,
    name: id,
    designLimits: {
      designSpeedKph: 80,
      minimumHorizontalRadius: 180,
      minimumLaneCenterRadius: 180,
      minimumSpiralLength: 25,
      maximumGrade: 0.06,
      maximumSuperelevation: 0.08,
      requireCurvatureContinuity: true,
    },
    lanes: [
      lane('left-shoulder', 1, 'shoulder', 0.75, 'edge'),
      lane(role, 2, role.includes('off') ? 'off-ramp' : role.includes('on') ? 'on-ramp' : 'driving', 3.75, 'edge'),
      lane('right-shoulder', 3, 'shoulder', 3, 'edge'),
    ],
  }
}

export function arterialTemplate(id: string): RoadTemplate {
  return {
    id,
    name: id,
    designLimits: { designSpeedKph: 70, minimumHorizontalRadius: 180, maximumGrade: 0.06 },
    lanes: [
      { ...lane('northbound', 1, 'driving', 3.5, 'solid'), side: 'left', direction: 'reversed' },
      { ...lane('southbound', 1, 'driving', 3.5, 'solid'), side: 'right' },
      { ...lane('right-shoulder', 2, 'shoulder', 1, 'edge'), side: 'right' },
      { ...lane('left-shoulder', 2, 'shoulder', 1, 'edge'), side: 'left' },
    ],
  }
}

export function serviceTemplate(id: string): RoadTemplate {
  return {
    id,
    name: id,
    designLimits: { designSpeedKph: 40, minimumHorizontalRadius: 45, maximumGrade: 0.08 },
    lanes: [
      lane('service-lane', 1, 'driving', 4, 'edge'),
      lane('parking', 2, 'parking', 3.2, 'edge'),
      lane('service-shoulder', 3, 'shoulder', 1, 'edge'),
    ],
  }
}

export function designRoad(
  id: string,
  templateId: string,
  start: { x: number; y: number; heading: number },
  elements: DesignAlignmentElement[],
  options: { routingZone?: string; elevation?: number } = {},
): RoadCommand[] {
  const commands: RoadCommand[] = [{
    type: 'draw',
    stroke: {
      id,
      name: id,
      routing: options.routingZone ? { throughTraffic: 'destination-only', destinationZoneId: options.routingZone } : undefined,
      templateSpans: [{ templateId, s: 0 }],
    },
    designAlignment: { id: `${id}-alignment`, start, elements },
  }]
  if (options.elevation !== undefined) {
    commands.push({ type: 'edit-vertical-profile', strokeId: id, elevation: [{ s: 0, a: options.elevation, b: 0, c: 0, d: 0 }] })
  }
  return commands
}

export function line(id: string, length: number): DesignAlignmentElement {
  return { id, kind: 'line', length }
}

export function turn(id: string, deflection: number, radius: number, transitionLength = 35): DesignAlignmentElement {
  return { id, kind: 'turn', deflection, radius, transitionLength }
}

export function directTerminal(
  id: string,
  kind: 'split' | 'merge',
  upstreamMainlineRoadId: string,
  downstreamMainlineRoadId: string,
  rampRoadId: string,
  auxiliaryMainlineRole: string,
  rampRole: string,
): RoadCommand {
  return {
    type: 'create-direct-ramp-terminal',
    spec: {
      id,
      kind,
      upstreamMainlineRoadId,
      downstreamMainlineRoadId,
      rampRoadId,
      coreLaneRoleMappings: ['left-shoulder', 'inner-through', 'outer-through'],
      auxiliaryMainlineRole,
      rampRole,
      shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
      requiredContinuity: 'g2',
      // Split noses need persistent source-owned protection. The mesher no
      // longer guesses this asset from road classification, so canonical
      // command scripts must author the same safety intent as the editor's
      // motorway-ramp workflow.
      terminalProtections: kind === 'split' ? [{
        id: `${id}-crash-cushion`,
        kind: 'crash-cushion',
        roadId: rampRoadId,
      }] : [],
    },
  }
}

export function laneFork(
  id: string,
  kind: 'split' | 'merge',
  trunkRoadId: string,
  branches: Array<{ roadId: string; trunkRole: string; branchRole: string }>,
): RoadCommand {
  return {
    type: 'create-direct-lane-fork',
    spec: {
      id,
      kind,
      trunkRoadId,
      branches: branches.map(({ roadId, trunkRole, branchRole }) => ({ roadId, roleMappings: [{ trunkRole, branchRole }] })),
      requiredContinuity: 'g2',
    },
  }
}

export function speed(roadId: string, length: number, laneRoles: string[] = ['inner-through', 'outer-through']): RoadCommand {
  return {
    type: 'add-regulation',
    regulation: { id: `${roadId}-speed`, kind: 'maximum-speed', roadId, laneRoles, sStart: 0, sEnd: length, maximumKph: 130 },
  }
}

function lane(
  role: string,
  order: number,
  type: RoadTemplate['lanes'][number]['type'],
  width: number,
  markingKind: 'broken' | 'solid' | 'edge',
): RoadTemplate['lanes'][number] {
  return {
    role,
    side: 'right',
    order,
    type,
    width,
    access: type === 'shoulder' ? ['emergency'] : ['car', 'bus', 'emergency'],
    boundaryMarkings: [{
      id: `${role}-boundary`,
      kind: markingKind,
      boundary: 'outer',
      width: markingKind === 'edge' ? 0.2 : 0.15,
      laneChange: markingKind === 'broken' ? 'both' : 'none',
    }],
  }
}
