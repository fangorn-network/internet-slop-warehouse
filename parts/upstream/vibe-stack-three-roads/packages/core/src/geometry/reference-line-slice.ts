import type { CubicPolynomial, GeometrySegment, ParamPoly3Segment, ReferenceLine } from '../model.ts'
import { shiftCubic } from './math.ts'
import { evaluateGeometrySegment, referenceLineLength } from './reference-line.ts'

const EPSILON = 1e-9

export function sliceReferenceLine(referenceLine: ReferenceLine, startS: number, endS: number): ReferenceLine {
  const totalLength = referenceLineLength(referenceLine)
  const start = Math.max(0, Math.min(totalLength, startS))
  const end = Math.max(start, Math.min(totalLength, endS))
  let outputS = 0
  const geometry: GeometrySegment[] = []

  for (const segment of referenceLine.geometry) {
    const overlapStart = Math.max(start, segment.s)
    const overlapEnd = Math.min(end, segment.s + segment.length)
    if (overlapEnd - overlapStart <= EPSILON) continue
    const sliced = sliceGeometrySegment(
      segment,
      overlapStart - segment.s,
      overlapEnd - segment.s,
      outputS,
    )
    geometry.push(sliced)
    outputS += sliced.length
  }

  return { geometry }
}

function sliceGeometrySegment(
  segment: GeometrySegment,
  localStart: number,
  localEnd: number,
  outputS: number,
): GeometrySegment {
  const startPose = evaluateGeometrySegment(segment, localStart)
  const length = localEnd - localStart
  const base = {
    s: outputS,
    x: startPose.x,
    y: startPose.y,
    heading: startPose.heading,
    length,
  }

  if (segment.kind === 'line') return { ...base, kind: 'line' }
  if (segment.kind === 'arc') return { ...base, kind: 'arc', curvature: segment.curvature }
  if (segment.kind === 'spiral') {
    return {
      ...base,
      kind: 'spiral',
      curvatureStart: spiralCurvatureAt(segment, localStart),
      curvatureEnd: spiralCurvatureAt(segment, localEnd),
    }
  }
  return sliceParamPoly3(segment, localStart, localEnd, outputS)
}

function spiralCurvatureAt(segment: Extract<GeometrySegment, { kind: 'spiral' }>, localS: number): number {
  const ratio = segment.length <= EPSILON ? 0 : localS / segment.length
  return segment.curvatureStart + (segment.curvatureEnd - segment.curvatureStart) * ratio
}

function sliceParamPoly3(
  segment: ParamPoly3Segment,
  localStart: number,
  localEnd: number,
  outputS: number,
): ParamPoly3Segment {
  const startPose = evaluateGeometrySegment(segment, localStart)
  const pStart = segment.pRange === 'normalized' ? localStart / segment.length : localStart
  const pEnd = segment.pRange === 'normalized' ? localEnd / segment.length : localEnd
  const pSpan = pEnd - pStart
  const shiftedU = normalizedSlicePolynomial(segment.u, pStart, pSpan)
  const shiftedV = normalizedSlicePolynomial(segment.v, pStart, pSpan)
  const angle = segment.heading - startPose.heading
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)

  return {
    kind: 'param-poly3',
    s: outputS,
    x: startPose.x,
    y: startPose.y,
    heading: startPose.heading,
    length: localEnd - localStart,
    pRange: 'normalized',
    u: combinePolynomials(shiftedU, shiftedV, cos, -sin),
    v: combinePolynomials(shiftedU, shiftedV, sin, cos),
  }
}

function normalizedSlicePolynomial(poly: CubicPolynomial, pStart: number, pSpan: number): CubicPolynomial {
  const shifted = shiftCubic(poly, pStart)
  return {
    a: 0,
    b: shifted.b * pSpan,
    c: shifted.c * pSpan * pSpan,
    d: shifted.d * pSpan * pSpan * pSpan,
  }
}

function combinePolynomials(
  a: CubicPolynomial,
  b: CubicPolynomial,
  aScale: number,
  bScale: number,
): CubicPolynomial {
  return {
    a: a.a * aScale + b.a * bScale,
    b: a.b * aScale + b.b * bScale,
    c: a.c * aScale + b.c * bScale,
    d: a.d * aScale + b.d * bScale,
  }
}
