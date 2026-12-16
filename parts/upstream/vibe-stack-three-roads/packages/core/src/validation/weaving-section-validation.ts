import type { RoadNetwork, WeavingSection } from '../model.ts'
import type { ValidationDiagnostic } from './validation.ts'

export function validateCompiledWeavingSections(network: RoadNetwork): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const ids = new Set<string>()
  for (const weaving of network.weavingSections ?? []) {
    if (ids.has(weaving.id)) diagnostics.push(error(weaving, 'duplicate-weaving-section-id', `Duplicate weaving section ${weaving.id}`))
    ids.add(weaving.id)
    const road = network.roads.find((candidate) => candidate.id === weaving.roadId)
    if (!road) {
      diagnostics.push(error(weaving, 'weaving-road-missing', `Weaving section ${weaving.id} has no road ${weaving.roadId}`))
      continue
    }
    if (!network.junctions.some((junction) => junction.id === weaving.entryJunctionId)) {
      diagnostics.push(error(weaving, 'weaving-entry-junction-missing', `Weaving section ${weaving.id} has no entry junction`))
    }
    if (!network.junctions.some((junction) => junction.id === weaving.exitJunctionId)) {
      diagnostics.push(error(weaving, 'weaving-exit-junction-missing', `Weaving section ${weaving.id} has no exit junction`))
    }
    if (weaving.lanePairs.length === 0) {
      diagnostics.push(error(weaving, 'weaving-lane-pairs-empty', `Weaving section ${weaving.id} has no lane pairs`))
      continue
    }
    let station = weaving.sStart
    for (const pair of weaving.lanePairs) {
      const section = road.laneSections.find((candidate) => candidate.id === pair.sectionId)
      const through = section?.lanes.find((lane) => lane.id === pair.throughLaneId)
      const auxiliary = section?.lanes.find((lane) => lane.id === pair.weavingLaneId)
      if (!section || !through || !auxiliary) {
        diagnostics.push(error(weaving, 'weaving-lane-pair-missing', `Weaving section ${weaving.id} has an unresolved lane pair`, pair.sectionId))
        continue
      }
      if (Math.abs(pair.sStart - station) > 1e-6) {
        diagnostics.push(error(weaving, 'weaving-lane-pair-gap', `Weaving section ${weaving.id} has a lane-pair coverage gap`, pair.sectionId))
      }
      if (Math.sign(through.id) !== Math.sign(auxiliary.id)
        || Math.abs(Math.abs(auxiliary.id) - Math.abs(through.id)) !== 1) {
        diagnostics.push(error(weaving, 'weaving-lane-pair-not-adjacent', `Weaving section ${weaving.id} lane pair is not adjacent`, pair.sectionId))
      }
      const auxiliaryIsOutside = Math.abs(auxiliary.id) > Math.abs(through.id)
      const throughBoundary = auxiliaryIsOutside ? 'outer' : 'inner'
      const auxiliaryBoundary = auxiliaryIsOutside ? 'inner' : 'outer'
      const sharedBoundary = Math.sign(through.id) * Math.min(Math.abs(through.id), Math.abs(auxiliary.id))
      const boundaryMarkings = [
        ...(through.markings ?? []).filter((marking) => marking.boundary === throughBoundary),
        ...(auxiliary.markings ?? []).filter((marking) => marking.boundary === auxiliaryBoundary),
      ]
      if (!boundaryMarkings.some((marking) => marking.laneChange === 'both'
        && (marking.sStart ?? section.s) <= pair.sStart + 1e-7
        && (marking.sEnd ?? pair.sEnd) >= pair.sEnd - 1e-7)) {
        diagnostics.push(error(weaving, 'weaving-lane-change-policy', `Weaving section ${weaving.id} shared boundary ${sharedBoundary} does not permit both changes`, pair.sectionId))
      }
      station = pair.sEnd
    }
    if (Math.abs(station - weaving.sEnd) > 1e-6) {
      diagnostics.push(error(weaving, 'weaving-lane-pair-gap', `Weaving section ${weaving.id} does not cover its full range`))
    }
  }
  for (let left = 0; left < (network.weavingSections?.length ?? 0); left++) {
    for (let right = left + 1; right < network.weavingSections!.length; right++) {
      const a = network.weavingSections![left]
      const b = network.weavingSections![right]
      if (a.roadId === b.roadId
        && a.throughLaneRole === b.throughLaneRole
        && a.weavingLaneRole === b.weavingLaneRole
        && a.sStart < b.sEnd - 1e-7 && a.sEnd > b.sStart + 1e-7) {
        diagnostics.push(error(b, 'weaving-sections-overlap', `Weaving sections ${a.id} and ${b.id} overlap`))
      }
    }
  }
  return diagnostics
}

function error(
  weaving: WeavingSection,
  code: string,
  message: string,
  sectionId?: string,
): ValidationDiagnostic {
  return { severity: 'error', code, message, roadId: weaving.roadId, sectionId }
}
