import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadCommand } from '../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from './command-script-types.ts'

const draw = (id: string, x: number, y: number, heading: number, length: number): RoadCommand => ({
  type: 'draw',
  stroke: { id, geometry: [makeLineSegment(0, x, y, heading, length)], templateSpans: [{ templateId: 'de-urban-two-way|base', s: 0 }] },
})

export const priorityTCommandScript: CanonicalRoadCommandScript = {
  id: 'command-priority-t',
  name: 'Automatically resolved priority T',
  presetIds: ['de-urban-two-way'],
  automaticResolution: { junctionPortalSetback: 10 },
  commands: [
    draw('west', -80, 0, 0, 80),
    draw('east', 0, 0, 0, 80),
    draw('south', 0, -70, Math.PI / 2, 70),
  ],
}
