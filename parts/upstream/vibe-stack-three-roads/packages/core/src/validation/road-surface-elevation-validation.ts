import type { RoadNetwork, RoadSurfaceElevation } from '../model.ts'
import type { ValidationDiagnostic } from './validation.ts'

export function validateCompiledRoadSurfaceElevations(
  network: RoadNetwork,
): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const ids = new Set<string>()
  const roads = new Map(network.roads.map((road) => [road.id, road]))

  for (const elevation of network.roadSurfaceElevations ?? []) {
    if (ids.has(elevation.id)) {
      diagnostics.push(diagnostic('duplicate-road-surface-elevation-id', `Duplicate road surface elevation id ${elevation.id}`, elevation))
    }
    ids.add(elevation.id)
    const road = roads.get(elevation.roadId)
    if (!road) {
      diagnostics.push(diagnostic(
        'road-surface-elevation-road-missing',
        `Road surface elevation ${elevation.id} references missing road ${elevation.roadId}`,
        elevation,
      ))
      continue
    }
    const span = elevation.sEnd - elevation.sStart
    if (!Number.isFinite(elevation.sStart) || !Number.isFinite(elevation.sEnd)
      || elevation.sStart < 0 || elevation.sEnd <= elevation.sStart || elevation.sEnd > road.length) {
      diagnostics.push(diagnostic('road-surface-elevation-range-invalid', `Road surface elevation ${elevation.id} has an invalid range`, elevation))
    }
    if (!Number.isFinite(elevation.height) || elevation.height <= 0) {
      diagnostics.push(diagnostic('road-surface-elevation-height-invalid', `Road surface elevation ${elevation.id} has an invalid height`, elevation))
    }
    if (!Number.isFinite(elevation.rampLength) || elevation.rampLength <= 0 || elevation.rampLength * 2 > span) {
      diagnostics.push(diagnostic('road-surface-elevation-ramp-invalid', `Road surface elevation ${elevation.id} has invalid ramps`, elevation))
    }
  }
  return diagnostics
}

function diagnostic(
  code: string,
  message: string,
  elevation: RoadSurfaceElevation,
): ValidationDiagnostic {
  return { severity: 'error', code, message, roadId: elevation.roadId }
}
