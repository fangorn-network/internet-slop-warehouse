import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { movement, protectedUrbanTemplate, radial } from './script-support.ts'

const template: RoadTemplate = protectedUrbanTemplate('t091-protected-urban')
const arms = [['west', Math.PI], ['east', 0], ['north', Math.PI / 2]] as const
const junctionMovements = arms.flatMap(([from]) => arms.filter(([to]) => to !== from).flatMap(([to]) => [
  movement(`t091-car-${from}-${to}`, from, 'inbound-car', to, 'outbound-car', 7),
  movement(`t091-bike-${from}-${to}`, from, 'inbound-bike', to, 'outbound-bike', 10),
]))

export const t091ProtectedCycleCornerCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t091-protected-cycle-corner',
  name: 'T091 protected cycle track around junction corner',
  presetIds: [], templates: [template],
  commands: [
    ...arms.map(([id, angle]) => radial(`t091-${id}`, angle, 70, 14, template.id)),
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't091-junction',
        approaches: arms.map(([key]) => ({ key, roadId: `t091-${key}`, contactPoint: 'end' as const })),
        movements: junctionMovements,
        control: {
          kind: 'signal', controllerId: 't091-controller',
          groups: junctionMovements.map(({ id }) => ({ id: `${id}-group`, participantIds: [id] })),
          phases: junctionMovements.map(({ id }) => ({ id: `${id}-phase`, greenGroupIds: [`${id}-group`] })),
        },
      },
    },
  ],
}
