import { makeLineSegment } from '../../../geometry/reference-line.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

export const t018DrivewayClearZones = [
  { id: 't018-driveway-west', center: 60, length: 12 },
  { id: 't018-driveway-east', center: 122, length: 14 },
] as const

export const t018ParkingInterruptionsScript: CanonicalRoadCommandScript = {
  id: 'command-t018-parking-interruptions',
  name: 'T018 parking bays interrupted by driveways',
  presetIds: [],
  templates: [{
    id: 't018-parking-street-template',
    lanes: [
      { role: 'westbound', side: 'left', order: 1, type: 'driving', width: 3.2 },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.2 },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3.2 },
      { role: 'parking-lane', side: 'right', order: 2, type: 'parking', width: 2.5 },
      { role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.2 },
    ],
  }],
  commands: [
    {
      type: 'draw',
      stroke: {
        id: 't018-parking-street',
        geometry: [makeLineSegment(0, 0, 0, 0, 180)],
        templateSpans: [{ templateId: 't018-parking-street-template', s: 0 }],
      },
    },
    parkingRun('t018-parking-before-west-driveway', 10, 7),
    parkingRun('t018-parking-between-driveways', 70, 7),
    parkingRun('t018-parking-after-east-driveway', 133, 7),
    ...t018DrivewayClearZones.map(drivewayObject),
  ],
}

function parkingRun(id: string, s: number, count: number): RoadCommand {
  return {
    type: 'add-object',
    object: {
      id,
      roadId: 't018-parking-street',
      laneRole: 'parking-lane',
      anchor: 'center',
      containment: 'lane',
      allowedLaneTypes: ['parking'],
      kind: 'parking-space',
      orientation: 'parallel',
      s,
      length: 5.5,
      width: 2.2,
      repeat: { count, spacing: 6.5 },
    },
  }
}

function drivewayObject(driveway: typeof t018DrivewayClearZones[number]): RoadCommand {
  return {
    type: 'add-object',
    object: {
      id: driveway.id,
      roadId: 't018-parking-street',
      laneRole: 'parking-lane',
      anchor: 'center',
      containment: 'lane',
      allowedLaneTypes: ['parking'],
      kind: 'driveway',
      s: driveway.center,
      length: driveway.length,
      width: 2.3,
    },
  }
}
