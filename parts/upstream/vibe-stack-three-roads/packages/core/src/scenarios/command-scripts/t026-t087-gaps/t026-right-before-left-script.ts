import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { allMovements, drawLine, port } from './script-support.ts'
import { residentialTemplate } from './templates.ts'

const template = residentialTemplate('t026-residential-street')
const arms = [
  ['west', { x: -70, y: 0 }, { x: -10, y: 0 }],
  ['east', { x: 70, y: 0 }, { x: 10, y: 0 }],
  ['south', { x: 0, y: -70 }, { x: 0, y: -10 }],
  ['north', { x: 0, y: 70 }, { x: 0, y: 10 }],
] as const

export const t026RechtsVorLinksScript: CanonicalRoadCommandScript = {
  id: 'command-t026-right-before-left',
  name: 'T026 Residential Street Right-before-left crossing',
  presetIds: [],
  templates: [template],
  commands: [
    ...arms.map(([key, start, end]) => drawLine(`t026-${key}`, start, end, template.id)),
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't026-crossing',
        approaches: arms.map(([key]) => port(key, `t026-${key}`)),
        movements: allMovements(arms.map(([key]) => key), 4),
        control: { kind: 'uncontrolled', rule: 'right-before-left' },
      },
    },
  ],
}
