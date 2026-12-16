import type { Point2, ReferenceLine } from '../model.ts'
import { intersectPolygons, polygonComponentsArea } from '../topology/polygon-boolean.ts'
import { isSimplePolygonRing } from '../topology/polygon-ring.ts'
import { sampleReferenceLine } from './reference-line.ts'

const VALIDATION_CHORD_ERROR = 1e-3
const OVERLAP_AREA_TOLERANCE = 1e-8

export interface AnalyticCorridorBand {
  id: string
  perimeter: ReferenceLine
}

export function assertSimpleCorridorBand(band: AnalyticCorridorBand): void {
  if (!isSimplePolygonRing(validationRing(band.perimeter))) {
    throw new Error(`Turbo roundabout corridor ${band.id} is self-intersecting`)
  }
}

export function assertNonOverlappingCorridorBands(
  bands: readonly AnalyticCorridorBand[],
): void {
  const rings = bands.map((band) => validationRing(band.perimeter))
  for (let leftIndex = 0; leftIndex < bands.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < bands.length; rightIndex++) {
      const overlapArea = polygonComponentsArea(intersectPolygons(rings[leftIndex], [rings[rightIndex]]))
      if (overlapArea > OVERLAP_AREA_TOLERANCE) {
        throw new Error(
          `Turbo roundabout corridors ${bands[leftIndex].id} and ${bands[rightIndex].id} overlap`,
        )
      }
    }
  }
}

function validationRing(perimeter: ReferenceLine): Point2[] {
  return sampleReferenceLine(perimeter, {
    step: 1,
    maxChordError: VALIDATION_CHORD_ERROR,
    maxHeadingDelta: Math.PI / 90,
  })
}
