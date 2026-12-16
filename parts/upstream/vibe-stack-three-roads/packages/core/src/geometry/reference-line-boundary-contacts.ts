import type { Point2, ReferenceLine } from '../model.ts'
import { evaluateReferenceLine, referenceLineLength } from './reference-line.ts'

export interface ReferenceLineBoundaryContactOptions {
  step: number
  tolerance: number
}

export interface ReferenceLineBoundaryContact {
  leftS: number
  rightS: number
  point: Point2
}

export interface ReferenceLineBoundaryInterval {
  startS: number
  endS: number
  start: Point2
  end: Point2
}

/**
 * Finds transverse contacts where either reference line ends on the other.
 * A sampled chord can sit wholly on the convex side of a curved host, so an
 * exact endpoint contact needs a curve-to-point check independent of approach.
 */
export function findReferenceLineBoundaryContacts(
  left: ReferenceLine,
  right: ReferenceLine,
  options: ReferenceLineBoundaryContactOptions,
  leftIntervals?: readonly ReferenceLineBoundaryInterval[],
  rightIntervals?: readonly ReferenceLineBoundaryInterval[],
): ReferenceLineBoundaryContact[] {
  const leftLength = referenceLineLength(left)
  const rightLength = referenceLineLength(right)
  return [
    ...contactsForEndpoint(left, right, 0, options, false, leftIntervals),
    ...contactsForEndpoint(left, right, rightLength, options, false, leftIntervals),
    ...contactsForEndpoint(right, left, 0, options, true, rightIntervals),
    ...contactsForEndpoint(right, left, leftLength, options, true, rightIntervals),
  ]
}

function contactsForEndpoint(
  host: ReferenceLine,
  endpointLine: ReferenceLine,
  endpointStation: number,
  options: ReferenceLineBoundaryContactOptions,
  swapsOutput: boolean,
  intervals?: readonly ReferenceLineBoundaryInterval[],
): ReferenceLineBoundaryContact[] {
  const endpointPose = evaluateReferenceLine(endpointLine, endpointStation)
  const contacts: ReferenceLineBoundaryContact[] = []

  const hostIntervals = intervals ?? boundaryIntervals(host, options.step)
  for (const interval of hostIntervals) {
      if (!intervalCanReachEndpoint(interval, endpointPose, options.step)) continue
      const hostStation = nearestStationInInterval(
        host,
        interval.startS,
        interval.endS,
        endpointPose,
      )
      const hostPose = evaluateReferenceLine(host, hostStation)
      if (Math.hypot(hostPose.x - endpointPose.x, hostPose.y - endpointPose.y) > options.tolerance) continue
      if (!isTransverse(hostPose.heading, endpointPose.heading, options)) continue

      const contact = {
        leftS: swapsOutput ? endpointStation : hostStation,
        rightS: swapsOutput ? hostStation : endpointStation,
        point: {
          x: (hostPose.x + endpointPose.x) * 0.5,
          y: (hostPose.y + endpointPose.y) * 0.5,
        },
      }
      if (
        !contacts.some((candidate) =>
          sameContact(candidate, contact, options.tolerance),
        )
      ) {
        contacts.push(contact)
      }
  }
  return contacts
}

function boundaryIntervals(referenceLine: ReferenceLine, step: number): ReferenceLineBoundaryInterval[] {
  return referenceLine.geometry.flatMap((segment) => {
    const intervalCount = Math.max(1, Math.ceil(segment.length / step))
    return Array.from({ length: intervalCount }, (_, index) => {
      const startS = segment.s + (segment.length * index) / intervalCount
      const endS = segment.s + (segment.length * (index + 1)) / intervalCount
      return {
        startS,
        endS,
        start: evaluateReferenceLine(referenceLine, startS),
        end: evaluateReferenceLine(referenceLine, endS),
      }
    })
  })
}

function intervalCanReachEndpoint(
  interval: ReferenceLineBoundaryInterval,
  point: Point2,
  step: number,
): boolean {
  return (
    Math.min(
      Math.hypot(interval.start.x - point.x, interval.start.y - point.y),
      Math.hypot(interval.end.x - point.x, interval.end.y - point.y),
    ) <=
    step * 2
  )
}

function nearestStationInInterval(
  referenceLine: ReferenceLine,
  intervalStart: number,
  intervalEnd: number,
  point: Point2,
): number {
  let start = intervalStart
  let end = intervalEnd
  for (let iteration = 0; iteration < 64; iteration++) {
    const first = start + (end - start) / 3
    const second = end - (end - start) / 3
    if (
      distanceSquared(referenceLine, first, point) <=
      distanceSquared(referenceLine, second, point)
    ) {
      end = second
    } else {
      start = first
    }
  }
  return (start + end) * 0.5
}

function distanceSquared(
  referenceLine: ReferenceLine,
  station: number,
  point: Point2,
): number {
  const pose = evaluateReferenceLine(referenceLine, station)
  return (pose.x - point.x) ** 2 + (pose.y - point.y) ** 2
}

function isTransverse(
  leftHeading: number,
  rightHeading: number,
  options: ReferenceLineBoundaryContactOptions,
): boolean {
  const threshold = Math.min(
    1e-3,
    Math.max(1e-8, 2 * Math.sqrt(options.tolerance / options.step)),
  )
  return Math.abs(Math.sin(leftHeading - rightHeading)) > threshold
}

function sameContact(
  left: ReferenceLineBoundaryContact,
  right: ReferenceLineBoundaryContact,
  tolerance: number,
): boolean {
  const stationTolerance = Math.max(1e-8, tolerance * 16)
  return (
    Math.abs(left.leftS - right.leftS) <= stationTolerance &&
    Math.abs(left.rightS - right.rightS) <= stationTolerance
  )
}
