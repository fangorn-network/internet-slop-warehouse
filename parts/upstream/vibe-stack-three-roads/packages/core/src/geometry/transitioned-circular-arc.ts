import type { ArcSegment, Pose2, SpiralSegment } from "../model.ts"
import { evaluateGeometrySegment } from "./reference-line.ts"

export interface TransitionedCircularArcSpec {
  start: Pick<Pose2, "x" | "y" | "heading">
  totalDeflection: number
  radius: number
  transitionLength: number
  startStation?: number
}

export interface TransitionedCircularArcResult {
  geometry: [SpiralSegment, ArcSegment, SpiralSegment]
  length: number
  arcLength: number
  curvature: number
  end: Pose2
}

/** Builds a zero-curvature to circular-arc to zero-curvature C2 turn. */
export function buildTransitionedCircularArc(
  spec: TransitionedCircularArcSpec
): TransitionedCircularArcResult {
  validateSpec(spec)

  const startStation = spec.startStation ?? 0
  const turnSign = Math.sign(spec.totalDeflection)
  const curvature = turnSign / spec.radius
  const transitionDeflection = spec.transitionLength / spec.radius
  const arcDeflection = Math.abs(spec.totalDeflection) - transitionDeflection
  const arcLength = arcDeflection * spec.radius

  const entry: SpiralSegment = {
    kind: "spiral",
    s: startStation,
    x: spec.start.x,
    y: spec.start.y,
    heading: spec.start.heading,
    length: spec.transitionLength,
    curvatureStart: 0,
    curvatureEnd: curvature,
  }
  const entryEnd = evaluateGeometrySegment(entry, entry.length)

  const arc: ArcSegment = {
    kind: "arc",
    s: entry.s + entry.length,
    x: entryEnd.x,
    y: entryEnd.y,
    heading: entryEnd.heading,
    length: arcLength,
    curvature,
  }
  const arcEnd = evaluateGeometrySegment(arc, arc.length)

  const exit: SpiralSegment = {
    kind: "spiral",
    s: arc.s + arc.length,
    x: arcEnd.x,
    y: arcEnd.y,
    heading: arcEnd.heading,
    length: spec.transitionLength,
    curvatureStart: curvature,
    curvatureEnd: 0,
  }
  const end = evaluateGeometrySegment(exit, exit.length)

  return {
    geometry: [entry, arc, exit],
    length: spec.transitionLength * 2 + arcLength,
    arcLength,
    curvature,
    end,
  }
}

function validateSpec(spec: TransitionedCircularArcSpec): void {
  const startStation = spec.startStation ?? 0
  const values = [
    spec.start.x,
    spec.start.y,
    spec.start.heading,
    spec.totalDeflection,
    spec.radius,
    spec.transitionLength,
    startStation,
  ]
  if (values.some((value) => !Number.isFinite(value))) {
    throw new Error("Transitioned circular arc values must be finite")
  }
  if (startStation < 0) {
    throw new Error(
      "Transitioned circular arc start station must be non-negative"
    )
  }
  if (spec.radius <= 0) {
    throw new Error("Transitioned circular arc radius must be positive")
  }
  if (spec.transitionLength <= 0) {
    throw new Error(
      "Transitioned circular arc transition length must be positive"
    )
  }

  const transitionDeflection = spec.transitionLength / spec.radius
  if (Math.abs(spec.totalDeflection) <= transitionDeflection) {
    throw new Error(
      "Transitioned circular arc total deflection must be large enough for two transitions and a positive arc"
    )
  }
}
