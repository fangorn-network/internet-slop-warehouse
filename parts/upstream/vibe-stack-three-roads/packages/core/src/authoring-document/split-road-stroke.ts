import type { CubicPolynomial } from '../model.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { sliceReferenceLine } from '../geometry/reference-line-slice.ts'
import { shiftCubic } from '../geometry/math.ts'
import type { RoadAuthoringDocument, RoadStroke, RoadStrokeEndpointLink, RoadTemplateSpan } from './document.ts'
import {
  remapDocumentAttachmentsAfterSplit,
} from './split-road-attachments.ts'
import { fitDocumentAttachmentsAfterAutomaticSplit } from './fit-automatic-split-attachments.ts'
import { remapStreetscapeAfterRoadSplit } from '../streetscape/streetscape-road-transforms.ts'

const EPSILON = 1e-7

export interface SplitRoadStrokeOptions {
  secondStrokeId?: string
  firstStrokeName?: string
  secondStrokeName?: string
  /** Resolved-document topology generation may fit sources; user Split stays strict. */
  attachmentPolicy?: 'strict' | 'automatic-fit'
}

export interface SplitRoadStrokeResult {
  document: RoadAuthoringDocument
  firstStrokeId: string
  secondStrokeId: string
}

/**
 * Splits an authored stroke without approximating its reference line or profiles.
 * An active taper, area marking, or repeated object across the cut is rejected.
 */
export function splitRoadStroke(
  document: RoadAuthoringDocument,
  strokeId: string,
  s: number,
  options: SplitRoadStrokeOptions = {},
): SplitRoadStrokeResult {
  const stroke = requireStroke(document, strokeId)
  const length = referenceLineLength({ geometry: stroke.geometry })
  if (s <= EPSILON || s >= length - EPSILON) throw new Error(`Split s=${s} must be inside stroke ${strokeId}`)
  if (isInsideTransition(stroke.templateSpans, s)) throw new Error(`Split s=${s} crosses an active template transition on ${strokeId}`)

  const secondStrokeId = options.secondStrokeId ?? `${strokeId}-split`
  if (document.strokes.some((candidate) => candidate.id === secondStrokeId)) {
    throw new Error(`Document already has stroke ${secondStrokeId}`)
  }

  const first: RoadStroke = {
    ...structuredClone(stroke),
    name: options.firstStrokeName ?? stroke.name,
    geometry: sliceReferenceLine({ geometry: stroke.geometry }, 0, s).geometry,
    elevation: sliceProfile(stroke.elevation, 0, s),
    superelevation: sliceProfile(stroke.superelevation, 0, s),
    templateSpans: spansBefore(stroke.templateSpans, s),
    links: { predecessor: structuredClone(stroke.links?.predecessor), successor: { roadId: secondStrokeId, contactPoint: 'start' } },
  }
  const second: RoadStroke = {
    ...structuredClone(stroke),
    id: secondStrokeId,
    derivedFromStrokeId: stroke.derivedFromStrokeId ?? stroke.id,
    name: options.secondStrokeName ?? (stroke.name ? `${stroke.name} continuation` : undefined),
    geometry: sliceReferenceLine({ geometry: stroke.geometry }, s, length).geometry,
    elevation: sliceProfile(stroke.elevation, s, length),
    superelevation: sliceProfile(stroke.superelevation, s, length),
    templateSpans: spansAfter(stroke.templateSpans, s),
    links: { predecessor: { roadId: stroke.id, contactPoint: 'end' }, successor: structuredClone(stroke.links?.successor) },
  }

  const strokes = document.strokes.flatMap((candidate) => candidate.id === stroke.id
    ? [first, second]
    : [rewriteLinkedStroke(candidate, stroke.id, secondStrokeId)])
  const splitDocument = { ...document, strokes }
  const remapped = options.attachmentPolicy === 'automatic-fit'
    ? fitDocumentAttachmentsAfterAutomaticSplit(
        splitDocument,
        stroke.id,
        secondStrokeId,
        s,
        length,
      )
    : remapDocumentAttachmentsAfterSplit(
        splitDocument,
        stroke.id,
        secondStrokeId,
        s,
      )
  return {
    document: remapStreetscapeAfterRoadSplit(
      remapped,
      stroke.id,
      secondStrokeId,
      s,
      length,
    ),
    firstStrokeId: stroke.id,
    secondStrokeId,
  }
}

function spansBefore(spans: RoadTemplateSpan[], splitS: number): RoadTemplateSpan[] {
  return [...spans].filter((span) => span.s < splitS - EPSILON).map((span) => structuredClone(span))
}

function spansAfter(spans: RoadTemplateSpan[], splitS: number): RoadTemplateSpan[] {
  const sorted = [...spans].sort((a, b) => a.s - b.s)
  const active = sorted.filter((span) => span.s <= splitS + EPSILON).at(-1)
  if (!active) throw new Error('Road stroke has no active template at split')
  const startsAtSplit = Math.abs(active.s - splitS) <= EPSILON
  const first = { ...structuredClone(active), s: 0 }
  if (!startsAtSplit) delete first.transitionLength
  return [first, ...sorted.filter((span) => span.s > splitS + EPSILON).map((span) => ({ ...structuredClone(span), s: span.s - splitS }))]
}

function isInsideTransition(spans: RoadTemplateSpan[], s: number): boolean {
  return spans.some((span) => span.transitionLength && s > span.s + EPSILON && s < span.s + span.transitionLength - EPSILON)
}

function rewriteLinkedStroke(stroke: RoadStroke, oldRoadId: string, secondRoadId: string): RoadStroke {
  const rewrite = (link: RoadStrokeEndpointLink | undefined): RoadStrokeEndpointLink | undefined => {
    if (!link || link.roadId !== oldRoadId) return link
    return { ...link, roadId: link.contactPoint === 'start' ? oldRoadId : secondRoadId }
  }
  const predecessor = rewrite(stroke.links?.predecessor)
  const successor = rewrite(stroke.links?.successor)
  return predecessor === stroke.links?.predecessor && successor === stroke.links?.successor
    ? stroke
    : { ...stroke, links: { predecessor, successor } }
}

function requireStroke(document: RoadAuthoringDocument, strokeId: string): RoadStroke {
  const stroke = document.strokes.find((candidate) => candidate.id === strokeId)
  if (!stroke) throw new Error(`Document has no stroke ${strokeId}`)
  return stroke
}

function sliceProfile<T extends CubicPolynomial & { s: number }>(records: T[] | undefined, startS: number, endS: number): T[] | undefined {
  if (!records?.length) return undefined
  const sorted = [...records].sort((a, b) => a.s - b.s)
  const active = sorted.filter((record) => record.s <= startS + EPSILON).at(-1)
  const within = sorted.filter((record) => record.s > startS + EPSILON && record.s < endS - EPSILON)
  const first = active ? [{ ...active, ...shiftCubic(active, startS - active.s), s: 0 }] : []
  return [...first, ...within.map((record) => ({ ...record, s: record.s - startS }))]
}
