import type { JunctionControlPlan } from '../model.ts'
import type { JunctionIntent } from './document.ts'

export interface ApproachSignalControlSpec {
  controllerId: string
  junction: Pick<JunctionIntent, 'ports' | 'maneuvers'>
  /** Each phase lists approach port IDs released together. Defaults to one approach per phase. */
  phases?: Array<{ id: string; greenApproachIds: string[] }>
}

/** Builds complete signal ownership by grouping every maneuver under its source approach. */
export function createApproachSignalControl(spec: ApproachSignalControlSpec): JunctionControlPlan {
  if (!spec.controllerId?.trim()) throw new Error('Signal controller ID is required')
  const approachIds = spec.junction.ports.map((port) => port.id).filter((id): id is string => Boolean(id))
  if (approachIds.length !== spec.junction.ports.length || new Set(approachIds).size !== approachIds.length) {
    throw new Error('Signal approaches need distinct explicit port IDs')
  }
  const groups = approachIds.map((approachId) => ({
    id: approachId,
    participantIds: spec.junction.maneuvers
      .filter((maneuver) => maneuver.fromPortId === approachId)
      .map((maneuver) => maneuver.id),
  }))
  if (groups.some((group) => group.participantIds.length === 0)) {
    throw new Error('Every signal approach needs an entering maneuver')
  }
  const phases = spec.phases ?? approachIds.map((approachId) => ({
    id: `${approachId}-green`,
    greenApproachIds: [approachId],
  }))
  validatePhases(phases, new Set(approachIds))
  return {
    kind: 'signal',
    controllerId: spec.controllerId,
    groups,
    phases: phases.map((phase) => ({ id: phase.id, greenGroupIds: [...phase.greenApproachIds] })),
  }
}

function validatePhases(
  phases: NonNullable<ApproachSignalControlSpec['phases']>,
  approachIds: Set<string>,
): void {
  if (phases.length === 0) throw new Error('Signal control needs at least one phase')
  const phaseIds = new Set<string>()
  const released = new Set<string>()
  for (const phase of phases) {
    if (!phase.id?.trim() || phaseIds.has(phase.id)) throw new Error('Signal phases need distinct IDs')
    phaseIds.add(phase.id)
    if (phase.greenApproachIds.length === 0
      || new Set(phase.greenApproachIds).size !== phase.greenApproachIds.length) {
      throw new Error(`Signal phase ${phase.id} needs distinct green approaches`)
    }
    for (const approachId of phase.greenApproachIds) {
      if (!approachIds.has(approachId)) throw new Error(`Signal phase ${phase.id} references missing approach ${approachId}`)
      released.add(approachId)
    }
  }
  for (const approachId of approachIds) {
    if (!released.has(approachId)) throw new Error(`Signal approach ${approachId} is never released`)
  }
}
