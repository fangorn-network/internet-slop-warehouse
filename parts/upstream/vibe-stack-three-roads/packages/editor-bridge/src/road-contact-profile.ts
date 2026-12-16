import {
  elevationAt,
  gradeAt,
  superelevationAt,
  type ElevationRecord,
  type RoadStroke,
  type SuperelevationRecord,
} from '@three-roads/core'

export interface RoadContactProfile {
  elevation: number
  grade: number
  roll: number
}

/** Samples the editable source profile instead of depending on a compiled road. */
export function roadContactProfile(stroke: RoadStroke, station: number): RoadContactProfile {
  return {
    elevation: elevationAt(stroke.elevation, station),
    grade: gradeAt(stroke.elevation, station),
    roll: superelevationAt(stroke.superelevation, station),
  }
}

/**
 * Preserves the connected grade, then eases to a constant grade that reaches
 * the elevation requested by the draw gesture. The records remain ordinary
 * editable source profile data.
 */
export function extensionElevationProfile(
  contact: RoadContactProfile,
  endElevation: number,
  length: number,
  maximumGrade?: number,
): ElevationRecord[] {
  assertProfileInputs(contact, length)
  if (!Number.isFinite(endElevation)) throw new Error('Road extension end elevation must be finite')
  if (maximumGrade !== undefined && (!Number.isFinite(maximumGrade) || maximumGrade < 0)) {
    throw new Error('Road extension maximum grade must be finite and non-negative')
  }

  const elevationChange = endElevation - contact.elevation
  const averageGrade = elevationChange / length
  assertGradeCanFit(contact.grade, averageGrade, maximumGrade)
  if (Math.abs(contact.grade - averageGrade) <= 1e-12) {
    return [constantElevation(contact.elevation, contact.grade)]
  }

  let transitionLength = Math.min(30, length)
  let continuingGrade = continuingGradeFor(
    elevationChange,
    length,
    transitionLength,
    contact.grade,
  )
  if (maximumGrade !== undefined) {
    for (let iteration = 0; iteration < 64 && Math.abs(continuingGrade) > maximumGrade + 1e-9; iteration++) {
      transitionLength *= 0.5
      continuingGrade = continuingGradeFor(
        elevationChange,
        length,
        transitionLength,
        contact.grade,
      )
    }
    if (Math.abs(continuingGrade) > maximumGrade + 1e-7) {
      throw new Error(
        `Road extension cannot match ${(contact.grade * 100).toFixed(1)}% contact grade and reach the requested elevation within ${(maximumGrade * 100).toFixed(1)}% grade`,
      )
    }
  }

  const transitionElevation = contact.elevation
    + (contact.grade + continuingGrade) * transitionLength * 0.5
  const records: ElevationRecord[] = [{
    s: 0,
    a: contact.elevation,
    b: contact.grade,
    c: (continuingGrade - contact.grade) / (2 * transitionLength),
    d: 0,
  }]
  if (transitionLength < length - 1e-7) {
    records.push({
      s: transitionLength,
      a: transitionElevation,
      b: continuingGrade,
      c: 0,
      d: 0,
    })
  }
  return records
}

/** Smoothly returns inherited banking to level without breaking the contact. */
export function extensionBankingProfile(
  contactRoll: number,
  length: number,
): SuperelevationRecord[] | undefined {
  if (!Number.isFinite(contactRoll) || !Number.isFinite(length) || length <= 0) {
    throw new Error('Road extension banking needs a finite roll and positive length')
  }
  if (Math.abs(contactRoll) <= 1e-12) return undefined
  const transitionLength = Math.min(60, length)
  const records: SuperelevationRecord[] = [{
    s: 0,
    a: contactRoll,
    b: 0,
    c: -3 * contactRoll / transitionLength ** 2,
    d: 2 * contactRoll / transitionLength ** 3,
  }]
  if (transitionLength < length - 1e-7) {
    records.push({ s: transitionLength, a: 0, b: 0, c: 0, d: 0 })
  }
  return records
}

/** Elevation of a point displaced laterally on the source road's banked plane. */
export function roadSurfaceElevationAtOffset(
  contact: RoadContactProfile,
  lateralOffset: number,
): number {
  if (!Number.isFinite(lateralOffset)) throw new Error('Road contact lateral offset must be finite')
  const lateralVerticalComponent = Math.sin(contact.roll) / Math.hypot(1, contact.grade)
  return contact.elevation + lateralOffset * lateralVerticalComponent
}

/** Exact point on the banked source frame for a horizontal reference-line pose. */
export function roadSurfacePointAtOffset(
  reference: { x: number; y: number; heading: number },
  contact: RoadContactProfile,
  lateralOffset: number,
): { x: number; y: number; elevation: number } {
  if (![reference.x, reference.y, reference.heading, lateralOffset].every(Number.isFinite)) {
    throw new Error('Road contact pose and lateral offset must be finite')
  }
  const slopeScale = Math.hypot(1, contact.grade)
  const along = -lateralOffset * contact.grade * Math.sin(contact.roll) / slopeScale
  const left = lateralOffset * Math.cos(contact.roll)
  return {
    x: reference.x + along * Math.cos(reference.heading) - left * Math.sin(reference.heading),
    y: reference.y + along * Math.sin(reference.heading) + left * Math.cos(reference.heading),
    elevation: roadSurfaceElevationAtOffset(contact, lateralOffset),
  }
}

function continuingGradeFor(
  elevationChange: number,
  length: number,
  transitionLength: number,
  contactGrade: number,
): number {
  return (elevationChange - contactGrade * transitionLength * 0.5)
    / (length - transitionLength * 0.5)
}

function assertProfileInputs(contact: RoadContactProfile, length: number): void {
  if (!Number.isFinite(length) || length <= 0) throw new Error('Road extension profile length must be positive and finite')
  if (![contact.elevation, contact.grade, contact.roll].every(Number.isFinite)) {
    throw new Error('Connected road contact profile must be finite')
  }
}

function assertGradeCanFit(
  contactGrade: number,
  averageGrade: number,
  maximumGrade: number | undefined,
): void {
  if (maximumGrade === undefined) return
  if (Math.abs(contactGrade) > maximumGrade + 1e-7) {
    throw new Error(
      `Connected road grade ${(contactGrade * 100).toFixed(1)}% exceeds this road's ${(maximumGrade * 100).toFixed(1)}% limit`,
    )
  }
  if (Math.abs(averageGrade) > maximumGrade + 1e-7) {
    throw new Error(
      `Requested endpoint needs ${(averageGrade * 100).toFixed(1)}% average grade, above this road's ${(maximumGrade * 100).toFixed(1)}% limit`,
    )
  }
}

function constantElevation(elevation: number, grade: number): ElevationRecord {
  return { s: 0, a: elevation, b: grade, c: 0, d: 0 }
}
