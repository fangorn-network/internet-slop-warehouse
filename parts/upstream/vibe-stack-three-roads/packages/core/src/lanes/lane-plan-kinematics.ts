import type { CubicPolynomial, Lane, LaneSection, Road } from '../model.ts'
import {
  evaluateCubic,
  evaluateCubicDerivative,
  evaluateCubicSecondDerivative,
} from '../geometry/math.ts'
import {
  evaluateReferenceOffsetKinematics,
  type ReferenceOffsetKinematics,
  type ScalarKinematics,
} from '../geometry/reference-offset-kinematics.ts'

export function evaluateLaneCenterPlanKinematics(
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
): ReferenceOffsetKinematics {
  const localS = s - section.s
  const innerOrdinal = Math.sign(lane.id) * (Math.abs(lane.id) - 1)
  const inner = laneBoundaryOffsetKinematicsAt(section, innerOrdinal, localS)
  const outer = laneBoundaryOffsetKinematicsAt(section, lane.id, localS)
  const center = scale(add(inner, outer), 0.5)
  const roadOffset = stationRecordKinematics(road.laneOffsets, s, 's')
  const surfaceOffset = add(center, roadOffset)
  const roll = stationRecordKinematics(road.superelevation, s, 's')
  const cosine = Math.cos(roll.value)
  const sine = Math.sin(roll.value)
  const projected = {
    value: surfaceOffset.value * cosine,
    first: surfaceOffset.first * cosine - surfaceOffset.value * sine * roll.first,
    second: surfaceOffset.second * cosine
      - 2 * surfaceOffset.first * sine * roll.first
      - surfaceOffset.value * cosine * roll.first ** 2
      - surfaceOffset.value * sine * roll.second,
  }
  return evaluateReferenceOffsetKinematics(road.referenceLine, s, projected)
}

export function laneBoundaryOffsetKinematicsAt(
  section: LaneSection,
  boundaryOrdinal: number,
  localS: number,
): ScalarKinematics {
  if (boundaryOrdinal === 0) return zero()
  const lanes = new Map(section.lanes.map((lane) => [lane.id, lane]))
  const sign = Math.sign(boundaryOrdinal)
  let offset = zero()
  for (let order = 1; order <= Math.abs(boundaryOrdinal); order++) {
    const lane = lanes.get(sign * order)
    if (!lane) continue
    const border = localRecordKinematics(lane.borders, localS, 'sOffset')
    offset = border
      ? scale(clampNonNegative(border), sign)
      : add(offset, scale(clampNonNegative(localRecordKinematics(lane.widths, localS, 'sOffset') ?? zero()), sign))
  }
  return offset
}

function stationRecordKinematics<T extends CubicPolynomial>(
  records: T[] | undefined,
  station: number,
  key: 's',
): ScalarKinematics {
  return localRecordKinematics(records, station, key) ?? zero()
}

function localRecordKinematics<T extends CubicPolynomial>(
  records: T[] | undefined,
  station: number,
  key: 's' | 'sOffset',
): ScalarKinematics | undefined {
  const record = [...(records ?? [])]
    .sort((left, right) => Number(left[key as keyof T]) - Number(right[key as keyof T]))
    .filter((candidate) => Number(candidate[key as keyof T]) <= station + 1e-7)
    .at(-1)
  if (!record) return undefined
  const local = station - Number(record[key as keyof T])
  return {
    value: evaluateCubic(record, local),
    first: evaluateCubicDerivative(record, local),
    second: evaluateCubicSecondDerivative(record, local),
  }
}

function clampNonNegative(value: ScalarKinematics): ScalarKinematics {
  return value.value < 0 ? zero() : value
}

function add(left: ScalarKinematics, right: ScalarKinematics): ScalarKinematics {
  return {
    value: left.value + right.value,
    first: left.first + right.first,
    second: left.second + right.second,
  }
}

function scale(value: ScalarKinematics, factor: number): ScalarKinematics {
  return { value: value.value * factor, first: value.first * factor, second: value.second * factor }
}

function zero(): ScalarKinematics {
  return { value: 0, first: 0, second: 0 }
}
