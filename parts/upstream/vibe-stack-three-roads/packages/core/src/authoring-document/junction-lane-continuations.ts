import type { RoadContinuity } from '../model.ts'
import type { JunctionIntent, JunctionLaneContinuationIntent } from './document.ts'
import { junctionPortId } from './junction-ports.ts'

export interface JunctionLaneContinuationSpec {
  id: string
  fromPortId: string
  fromLaneRole: string
  toPortId: string
  toLaneRole: string
  requiredContinuity?: RoadContinuity
  minimumRadius?: number
}

/** Adds typed physical bands such as sidewalk, curb, shoulder, and median continuations. */
export function addJunctionLaneContinuations(
  junction: JunctionIntent,
  specs: JunctionLaneContinuationSpec[],
): JunctionIntent {
  if (junction.kind !== 'common') throw new Error('Lane continuations require a common junction')
  const ports = new Map(junction.ports.map((port) => [junctionPortId(port), port]))
  const ids = new Set([
    ...junction.maneuvers.map((maneuver) => maneuver.id),
    ...(junction.laneContinuations ?? []).map((continuation) => continuation.id),
  ])
  const additions = specs.map((spec): JunctionLaneContinuationIntent => {
    const from = ports.get(spec.fromPortId)
    const to = ports.get(spec.toPortId)
    if (!from || !to) throw new Error(`Lane continuation ${spec.id} references a missing junction port`)
    if (from === to) throw new Error(`Lane continuation ${spec.id} cannot return to the same port`)
    if (!spec.id || ids.has(spec.id)) throw new Error(`Duplicate junction participant ID ${spec.id}`)
    if (!spec.fromLaneRole || !spec.toLaneRole) throw new Error('Lane continuations require source and target lane roles')
    if (spec.minimumRadius !== undefined
      && (!Number.isFinite(spec.minimumRadius) || spec.minimumRadius <= 0)) {
      throw new Error('Lane continuation minimum radius must be positive')
    }
    ids.add(spec.id)
    return {
      id: spec.id,
      fromRoadId: from.roadId,
      fromPortId: spec.fromPortId,
      fromLaneRole: spec.fromLaneRole,
      toRoadId: to.roadId,
      toPortId: spec.toPortId,
      toLaneRole: spec.toLaneRole,
      requiredContinuity: spec.requiredContinuity,
      minimumRadius: spec.minimumRadius,
    }
  })
  return {
    ...junction,
    laneContinuations: [...(junction.laneContinuations ?? []), ...additions],
  }
}
