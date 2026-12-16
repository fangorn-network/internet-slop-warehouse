import { addJunctionIntent } from './document-commands.ts'
import type { JunctionIntent, JunctionManeuver, RoadAuthoringDocument } from './document.ts'
import type { LaneMappedRoundaboutDesign } from './lane-mapped-roundabout-design.ts'
import {
  createLaneMappedRoundaboutManeuvers,
} from './lane-mapped-roundabout-maneuvers.ts'
import {
  createRoundaboutCentralIsland,
  createRoundaboutSplitterIsland,
} from './lane-mapped-roundabout-source-objects.ts'
import type {
  CreateLaneMappedRoundaboutSpec,
  LaneMappedRoundaboutArmSpec,
} from './lane-mapped-roundabout-types.ts'
import { solveLaneMappedRoundaboutThroat } from './lane-mapped-roundabout-throat.ts'
import type { RoundaboutThroat } from './roundabout-throat.ts'

export interface LaneMappedRoundaboutJunctionIds {
  ringIds: string[]
  junctionIds: string[]
}

export function addLaneMappedRoundaboutJunctions(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
  arms: LaneMappedRoundaboutArmSpec[],
  design: LaneMappedRoundaboutDesign,
  ids: LaneMappedRoundaboutJunctionIds,
): RoadAuthoringDocument {
  let next = document
  for (let index = 0; index < arms.length; index++) {
    next = addJunctionIntent(next, createArmJunction(document, spec, arms, design, ids, index))
  }
  return next
}

function createArmJunction(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
  arms: LaneMappedRoundaboutArmSpec[],
  design: LaneMappedRoundaboutDesign,
  ids: LaneMappedRoundaboutJunctionIds,
  index: number,
): JunctionIntent {
  const arm = arms[index]
  const incomingRingId = ids.ringIds[(index - 1 + arms.length) % arms.length]
  const outgoingRingId = ids.ringIds[index]
  const throat = solveLaneMappedRoundaboutThroat(document, spec, arm, design)
  const maneuvers = createLaneMappedRoundaboutManeuvers(
    spec, arm, design, incomingRingId, outgoingRingId, throat,
  )
  const connectorCorridors = createConnectorCorridors(
    arm,
    maneuvers.circulating,
    maneuvers.entries,
    maneuvers.exits,
    throat,
  )
  const circulating = maneuvers.circulating.map((maneuver) =>
    maneuvers.circulating.length > 1
      ? { ...maneuver, connectorGeometry: undefined }
      : maneuver)

  return {
    id: ids.junctionIds[index],
    name: `${spec.name ?? spec.id} ${arm.key} terminal`,
    kind: 'common',
    ports: [
      { id: `${arm.key}-ring-in`, roadId: incomingRingId, contactPoint: 'end' },
      { id: `${arm.key}-ring-out`, roadId: outgoingRingId, contactPoint: 'start' },
      { id: `${arm.key}-arm`, roadId: arm.roadId, contactPoint: 'end' },
    ],
    maneuvers: [...circulating, ...maneuvers.entries, ...maneuvers.exits],
    connectorCorridors,
    control: maneuvers.circulating.length > 0
      ? { kind: 'roundabout', circulatingManeuverIds: maneuvers.circulating.map(({ id }) => id) }
      : undefined,
    objects: [
      ...(index === 0 ? [createRoundaboutCentralIsland(spec)] : []),
      ...(spec.splitterIslands === false
        ? []
        : [createRoundaboutSplitterIsland(spec, arm, throat.splitterPolygon)]),
    ],
  }
}

function createConnectorCorridors(
  arm: LaneMappedRoundaboutArmSpec,
  circulating: JunctionManeuver[],
  entries: JunctionManeuver[],
  exits: JunctionManeuver[],
  throat: RoundaboutThroat,
): JunctionIntent['connectorCorridors'] {
  return [
    ...(circulating.length > 1 ? [{
      id: `${arm.key}-circulation`,
      maneuverIds: circulating.map(({ id }) => id),
      geometry: requiredConnectorGeometry(circulating[0], `${arm.key} circulation`),
      requiredContinuity: circulating[0].requiredContinuity,
    }] : []),
    ...(entries.length > 1 ? [{
      id: `${arm.key}-entry`,
      maneuverIds: entries.map(({ id }) => id),
      geometry: throat.entryGeometry,
    }] : []),
    ...(exits.length > 1 ? [{
      id: `${arm.key}-exit`,
      maneuverIds: exits.map(({ id }) => id),
      geometry: throat.exitGeometry,
    }] : []),
  ]
}

function requiredConnectorGeometry(maneuver: JunctionManeuver, label: string) {
  if (!maneuver.connectorGeometry?.length) {
    throw new Error(`Roundabout ${label} needs exact connector geometry`)
  }
  return maneuver.connectorGeometry
}
