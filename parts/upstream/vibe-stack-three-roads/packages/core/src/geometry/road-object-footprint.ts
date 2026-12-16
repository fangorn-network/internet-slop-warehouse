import type { Point2, Road, RoadObject } from '../model.ts'
import { stToWorld } from './reference-line.ts'

export interface StationOffsetPoint {
  s: number
  t: number
}

/** Returns every repeated rectangular footprint in road-local station/offset coordinates. */
export function roadObjectFootprintsST(object: RoadObject): StationOffsetPoint[][] {
  if (!(object.length && object.length > 0) || !(object.width && object.width > 0)) return []
  const orientation = objectAxis(object)
  const across = { ds: -orientation.dt, dt: orientation.ds }
  const count = object.repeat?.count ?? 1
  const spacing = object.repeat?.spacing ?? defaultSpacing(object)
  return Array.from({ length: count }, (_, index) => {
    const centerS = object.s + index * spacing
    const centerT = object.repeat?.lateralOffsets?.[index] ?? object.t
    const points = ([-1, 1] as const).flatMap((along) => ([-1, 1] as const).map((lateral) => ({
      s: centerS
        + orientation.ds * object.length! * 0.5 * along
        + across.ds * object.width! * 0.5 * lateral,
      t: centerT
        + orientation.dt * object.length! * 0.5 * along
        + across.dt * object.width! * 0.5 * lateral,
    })))
    const center = points.reduce(
      (sum, point) => ({ s: sum.s + point.s / points.length, t: sum.t + point.t / points.length }),
      { s: 0, t: 0 },
    )
    return points.sort((left, right) =>
      Math.atan2(left.t - center.t, left.s - center.s) - Math.atan2(right.t - center.t, right.s - center.s))
  })
}

export function roadObjectFootprintsWorld(road: Road, object: RoadObject): Point2[][] {
  if (object.kind !== 'parking-space' && Math.abs(object.heading ?? 0) <= 1e-9
    && object.length && object.length > 0 && object.width && object.width > 0) {
    const count = object.repeat?.count ?? 1
    const spacing = object.repeat?.spacing ?? defaultSpacing(object)
    return Array.from({ length: count }, (_, index) => {
      const centerS = object.s + index * spacing
      const centerT = object.repeat?.lateralOffsets?.[index] ?? object.t
      const startS = centerS - object.length! * 0.5
      const endS = centerS + object.length! * 0.5
      const intervals = Math.max(1, Math.ceil(object.length! / 0.5))
      const stations = Array.from({ length: intervals + 1 }, (_, sample) =>
        startS + (endS - startS) * sample / intervals)
      const inner = stations.map((s) => stToWorld(road.referenceLine, s, centerT - object.width! * 0.5))
      const outer = stations.map((s) => stToWorld(road.referenceLine, s, centerT + object.width! * 0.5))
      return [...inner, ...outer.reverse()]
    })
  }
  return roadObjectFootprintsST(object).map((footprint) =>
    footprint.map((point) => stToWorld(road.referenceLine, point.s, point.t)))
}

function objectAxis(object: RoadObject): { ds: number; dt: number } {
  if (object.kind === 'parking-space') {
    const angle = object.orientation === 'parallel'
      ? Math.PI / 2
      : object.orientation === 'angled'
        ? (object.angle ?? Math.PI / 3)
        : 0
    return { ds: Math.sin(angle), dt: Math.cos(angle) }
  }
  const heading = object.heading ?? 0
  return { ds: Math.cos(heading), dt: Math.sin(heading) }
}

function defaultSpacing(object: RoadObject): number {
  if (object.kind !== 'parking-space') return object.length ?? 1
  if (object.orientation === 'parallel') return object.length ?? 1
  const angle = object.orientation === 'angled' ? (object.angle ?? Math.PI / 3) : 0
  return (object.width ?? 1) / Math.max(Math.abs(Math.cos(angle)), 1e-3)
}
