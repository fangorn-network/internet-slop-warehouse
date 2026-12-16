import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { allOtherArmMovements, drawLine } from './script-support.ts'

const elevation = 12
const length = 64
const setback = 11
const grades = { west: 0.03, east: -0.018, south: 0.012, north: 0.024 } as const
const keys = ['west', 'east', 'south', 'north'] as const

const endTemplate: RoadTemplate = {
  id: 't058-end-template', designLimits: { maximumGrade: 0.06, minimumHorizontalRadius: 5 },
  lanes: [
    { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.2 },
    { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.2 },
  ],
}
const startTemplate: RoadTemplate = {
  ...endTemplate,
  id: 't058-start-template',
  lanes: [
    { role: 'inbound', side: 'left', order: 1, type: 'driving', width: 3.2 },
    { role: 'outbound', side: 'right', order: 1, type: 'driving', width: 3.2 },
  ],
}

export const t058SlopedJunctionCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t058-sloped-junction',
  name: 'T058 junction on slope',
  presetIds: [],
  templates: [endTemplate, startTemplate],
  commands: [
    drawLine('t058-west', -setback - length, 0, 0, length, endTemplate.id),
    drawLine('t058-east', setback, 0, 0, length, startTemplate.id),
    drawLine('t058-south', 0, -setback - length, Math.PI / 2, length, endTemplate.id),
    drawLine('t058-north', 0, setback, Math.PI / 2, length, startTemplate.id),
    ...keys.map((key) => ({
      type: 'edit-vertical-profile' as const,
      strokeId: `t058-${key}`,
      elevation: [{ s: 0, a: key === 'west' || key === 'south' ? elevation - grades[key] * length : elevation, b: grades[key], c: 0, d: 0 }],
    })),
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't058-sloped-junction',
        approaches: keys.map((key) => ({ key, roadId: `t058-${key}`, contactPoint: key === 'west' || key === 'south' ? 'end' as const : 'start' as const })),
        movements: allOtherArmMovements(keys),
      },
    },
  ],
}
