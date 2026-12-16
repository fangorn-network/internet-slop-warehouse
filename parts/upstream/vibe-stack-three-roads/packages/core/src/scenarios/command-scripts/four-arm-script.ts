import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadCommand } from '../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from './command-script-types.ts'

const draw = (id: string, x: number, y: number, heading: number, length: number): RoadCommand => ({
  type: 'draw',
  stroke: { id, geometry: [makeLineSegment(0, x, y, heading, length)], templateSpans: [{ templateId: 'de-rural-two-way|base', s: 0 }] },
})

export const fourArmCommandScript: CanonicalRoadCommandScript = {
  id: 'command-four-arm',
  name: 'Automatically split four-arm intersection',
  presetIds: ['de-rural-two-way'],
  automaticResolution: { splitInteriorCrossings: true, junctionPortalSetback: 12 },
  commands: [
    draw('horizontal', -90, 0, 0, 180),
    draw('vertical', 0, -80, Math.PI / 2, 160),
  ],
}
