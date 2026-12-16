import {
  DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES,
  type RoadAuthoringDocument,
  type RoadNetwork,
} from "@three-roads/core"
import { compileAutomaticRoadDecorations } from "./automatic-rules.ts"
import {
  buildRoadDecorationKeepouts,
  resolveRoadDecorationClearance,
} from "./clearance-resolver.ts"
import { compileStreetscapeTracks } from "./compile-tracks.ts"
import { buildRoadDecorationSockets } from "./junction-sockets.ts"
import type { RoadDecorationPlan } from "./types.ts"

export function buildRoadStreetscapePlan(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
): RoadDecorationPlan {
  if (!hasDecorationIntent(network, document)) {
    return { networkId: network.id, instances: [], sockets: [], diagnostics: [] }
  }
  const sockets = buildRoadDecorationSockets(network)
  const tracks = compileStreetscapeTracks(network, document)
  const automatic = compileAutomaticRoadDecorations(network, document, sockets)
  const keepouts = buildRoadDecorationKeepouts(network, sockets)
  const clearance = resolveRoadDecorationClearance(
    [...tracks.candidates, ...automatic.candidates],
    keepouts,
    document.streetscape?.instanceOverrides ?? [],
  )
  return {
    networkId: network.id,
    instances: clearance.instances,
    sockets,
    diagnostics: [
      ...tracks.diagnostics,
      ...automatic.diagnostics,
      ...clearance.diagnostics,
    ].sort((left, right) => left.sourceId.localeCompare(right.sourceId)
      || left.code.localeCompare(right.code)
      || (left.instanceId ?? "").localeCompare(right.instanceId ?? "")),
  }
}

function hasDecorationIntent(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
): boolean {
  const streetscape = document.streetscape
  if ((streetscape?.tracks.length ?? 0) > 0 || (streetscape?.instanceOverrides.length ?? 0) > 0) return true
  if (streetscape?.ruleOverrides.some(({ enabled }) => enabled)) return true
  const rules = {
    ...DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES,
    ...streetscape?.automaticRules,
  }
  if (rules.speedSigns && (document.regulations?.length ?? 0) > 0) return true
  if (rules.semanticRoadObjects && (document.objects?.length ?? 0) > 0) return true
  if (rules.transitFurniture && (document.facilities?.length ?? 0) > 0) return true
  if (rules.safetyFurniture && ((document.markings?.length ?? 0) > 0 || (document.facilities?.length ?? 0) > 0)) return true
  const names = new Map(document.strokes.map(({ id, name }) => [id, name]))
  return network.junctions.some((junction) => {
    if (rules.trafficSignals && junction.control?.kind === "signal") return true
    if (rules.prioritySigns && (junction.control?.kind === "priority" || junction.control?.kind === "all-way-stop")) return true
    if (rules.junctionBollards) return true
    if (rules.streetNameSigns && new Set((junction.ports ?? []).flatMap(
      ({ roadId }) => names.get(roadId) ? [names.get(roadId)] : [],
    )).size >= 2) return true
    // The compiled connection graph is the authoritative source for one-way
    // approach detection. Let the automatic pass make the exact decision.
    return rules.noEntrySigns
      && junction.connections.some(({ sourceManeuverId }) => sourceManeuverId)
  })
}
