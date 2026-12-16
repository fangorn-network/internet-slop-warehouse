import { referenceLineLength } from '../geometry/reference-line.ts'
import type { RoadAuthoringDocument } from './document.ts'
import type { AuthoringDiagnostic } from './validation.ts'

export function validateRoadSurfaceElevationIntents(
  document: RoadAuthoringDocument,
  diagnostics: AuthoringDiagnostic[],
): void {
  const ids = new Set<string>()
  const roads = new Map(document.strokes.map((road) => [road.id, road]))

  for (const elevation of document.roadSurfaceElevations ?? []) {
    if (ids.has(elevation.id)) {
      diagnostics.push(error('duplicate-road-surface-elevation-id', `Duplicate road surface elevation id ${elevation.id}`, elevation.id))
    }
    ids.add(elevation.id)

    const road = roads.get(elevation.roadId)
    if (!road) {
      diagnostics.push(error(
        'road-surface-elevation-road-missing',
        `Road surface elevation ${elevation.id} references missing road ${elevation.roadId}`,
        elevation.id,
      ))
      continue
    }

    const roadLength = referenceLineLength({ geometry: road.geometry })
    const stationsAreFinite = Number.isFinite(elevation.sStart) && Number.isFinite(elevation.sEnd)
    if (!stationsAreFinite || elevation.sStart < 0 || elevation.sEnd <= elevation.sStart || elevation.sEnd > roadLength) {
      diagnostics.push(error(
        'road-surface-elevation-range-invalid',
        `Road surface elevation ${elevation.id} has an invalid range on road ${elevation.roadId}`,
        elevation.id,
      ))
    }
    if (!Number.isFinite(elevation.height) || elevation.height <= 0) {
      diagnostics.push(error(
        'road-surface-elevation-height-invalid',
        `Road surface elevation ${elevation.id} needs a positive finite height`,
        elevation.id,
      ))
    }
    const span = elevation.sEnd - elevation.sStart
    if (!Number.isFinite(elevation.rampLength) || elevation.rampLength <= 0 || elevation.rampLength * 2 > span) {
      diagnostics.push(error(
        'road-surface-elevation-ramp-invalid',
        `Road surface elevation ${elevation.id} needs ramps that fit inside its range`,
        elevation.id,
      ))
    }
  }
}

function error(code: string, message: string, sourceId: string): AuthoringDiagnostic {
  return { severity: 'error', code, message, sourceId }
}
