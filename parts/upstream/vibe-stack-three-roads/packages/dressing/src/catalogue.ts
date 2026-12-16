export type RoadDecorationAssetCategory = "regulatory" | "infrastructure" | "ambient"

export interface RoadDecorationAssetDefinition {
  id: string
  label: string
  category: RoadDecorationAssetCategory
  footprintRadius: number
  defaultPeriod: number
  defaultOrientation: "along-road" | "face-road"
}

export const ROAD_DECORATION_ASSETS: readonly RoadDecorationAssetDefinition[] = [
  asset("motorway.variable-message-gantry", "Variable message gantry", "regulatory", 1.2, 800, "along-road"),
  asset("motorway.overhead-direction-sign", "Overhead direction signs", "regulatory", 1.2, 1200, "along-road"),
  asset("motorway.roadside-direction-sign", "Roadside direction sign", "regulatory", 1, 800, "along-road"),
  asset("motorway.steel-safety-barrier", "Steel safety barrier", "infrastructure", 0.7, 4, "along-road"),
  asset("motorway.concrete-safety-barrier", "Concrete safety barrier", "infrastructure", 0.8, 4, "along-road"),
  asset("motorway.cable-safety-barrier", "Cable safety barrier", "infrastructure", 0.65, 4, "along-road"),
  asset("motorway.delineator-post", "Delineator post", "infrastructure", 0.25, 50, "face-road"),
  asset("motorway.noise-barrier", "Noise barrier", "infrastructure", 0.75, 4, "along-road"),
  asset("motorway.emergency-call-box", "Emergency call box", "infrastructure", 0.7, 1000, "face-road"),
  asset("streetlight", "Streetlight", "infrastructure", 0.45, 28, "face-road"),
  asset("tree.avenue", "Avenue tree", "ambient", 1.4, 10, "along-road"),
  asset("tree.mixed", "Mixed street tree", "ambient", 1.5, 12, "along-road"),
  asset("bench", "Bench", "ambient", 1.1, 48, "face-road"),
  asset("trash-can", "Litter bin", "ambient", 0.4, 38, "face-road"),
  asset("planter", "Planter", "ambient", 0.8, 18, "along-road"),
  asset("bollard.berlin", "Berlin bollard", "infrastructure", 0.22, 2, "face-road"),
  asset("bollard.steel", "Steel bollard", "infrastructure", 0.22, 2, "face-road"),
  asset("bicycle-rack", "Bicycle rack", "ambient", 1, 54, "face-road"),
  asset("fire-hydrant", "Fire hydrant", "infrastructure", 0.4, 60, "face-road"),
  asset("bus-stop", "Bus-stop shelter", "infrastructure", 1.7, 90, "face-road"),
  asset("transit.bus-stop-mast", "Bus stop H-mast", "infrastructure", 0.5, 90, "face-road"),
  asset("transit.tram-stop-mast", "Tram stop H-mast", "infrastructure", 0.5, 110, "face-road"),
  asset("transit.subway-mast", "Subway sign mast", "infrastructure", 0.5, 400, "face-road"),
  asset("transit.commuter-rail-mast", "CommuterRail sign mast", "infrastructure", 0.5, 400, "face-road"),
  asset("transit.dfi-display", "Departure display", "infrastructure", 0.6, 120, "face-road"),
  asset("transit.shelter", "Transit shelter", "infrastructure", 1.7, 120, "face-road"),
  asset("transit.tram-island-shelter", "Tram island shelter", "infrastructure", 2.2, 160, "face-road"),
  asset("transit.stop-bench", "Stop bench", "ambient", 1.1, 140, "face-road"),
  asset("transit.tram-catenary-mast", "Tram catenary mast", "infrastructure", 0.5, 28, "face-road"),
  asset("transit.subway-entrance", "Subway entrance", "infrastructure", 2.6, 420, "face-road"),
  asset("transit.ticket-machine", "Ticket machine", "infrastructure", 0.5, 110, "face-road"),
  // Flat pavement inlays. Long periods keep them sparse; the compiler slides
  // them off conflicts like any other item.
  asset("ground.manhole", "Manhole cover", "infrastructure", 0.4, 46, "along-road"),
  asset("ground.gully-grate", "Gully grate", "infrastructure", 0.5, 24, "along-road"),
  asset("ground.valve-cap", "Valve cap", "infrastructure", 0.2, 70, "along-road"),
  asset("ground.trench-patch", "Trench patch", "ambient", 0.5, 130, "along-road"),
  asset("ground.tactile-guiding", "Tactile guiding strip", "infrastructure", 0.4, 8, "along-road"),
  asset("ground.tactile-warning", "Tactile warning field", "infrastructure", 0.4, 1, "along-road"),
  asset("ground.tree-pit", "Baumscheibe", "ambient", 0.75, 12, "along-road"),
  asset("utility-pole", "Utility pole", "infrastructure", 0.45, 34, "face-road"),
  asset("utility-box", "Utility cabinet", "infrastructure", 0.7, 52, "face-road"),
  asset("hedge", "Hedge", "ambient", 1.1, 2, "along-road"),
  asset("fence", "Fence", "infrastructure", 1.1, 2, "along-road"),
  asset("traffic-signal", "Traffic signal", "regulatory", 0.7, 1, "face-road"),
  asset("street-name-sign", "Street-name sign", "regulatory", 0.5, 1, "face-road"),
  asset("road-sign.stop", "Stop sign", "regulatory", 0.45, 1, "face-road"),
  asset("road-sign.yield", "Yield sign", "regulatory", 0.45, 1, "face-road"),
  asset("road-sign.no-entry", "No-entry sign", "regulatory", 0.45, 1, "face-road"),
  asset("road-sign.speed", "Speed sign", "regulatory", 0.45, 1, "face-road"),
] as const

const definitions = new Map(ROAD_DECORATION_ASSETS.map((entry) => [entry.id, entry]))

export function roadDecorationAsset(id: string): RoadDecorationAssetDefinition | undefined {
  return definitions.get(id)
}

function asset(
  id: string,
  label: string,
  category: RoadDecorationAssetCategory,
  footprintRadius: number,
  defaultPeriod: number,
  defaultOrientation: RoadDecorationAssetDefinition["defaultOrientation"],
): RoadDecorationAssetDefinition {
  return { id, label, category, footprintRadius, defaultPeriod, defaultOrientation }
}
