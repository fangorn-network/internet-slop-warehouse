import { addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment, referenceLineLength } from '../../geometry/reference-line.ts'

/** Raw source state produced when an edit collapses a newly inserted stroke. */
export function buildT007ZeroLengthEditArtifactDocument(): RoadAuthoringDocument {
  let document = baseDocument()
  document = addRoadStroke(document, validStroke())
  return addRoadStroke(document, {
    id: 't007-collapsed-edit-artifact',
    geometry: [makeLineSegment(0, 12, 0, 0, 0)],
    templateSpans: [{ templateId: 't007-two-way', s: 0 }],
  })
}

/** T007 canonical source after the isolated zero-length edit artifact is discarded. */
export function buildT007CleanedZeroLengthEditArtifactDocument(): RoadAuthoringDocument {
  const malformed = buildT007ZeroLengthEditArtifactDocument()
  return {
    ...malformed,
    strokes: malformed.strokes.filter((stroke) => referenceLineLength({ geometry: stroke.geometry }) > 0),
  }
}

function baseDocument(): RoadAuthoringDocument {
  return addRoadTemplate(
    createRoadAuthoringDocument({
      id: 'canonical-t007-zero-length-edit-artifact',
      name: 'T007 cleaned zero-length edit artifact',
    }),
    {
      id: 't007-two-way',
      lanes: [
        { role: 'westbound', side: 'left', order: 1, type: 'driving', width: 3 },
        { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3 },
      ],
    },
  )
}

function validStroke(): RoadAuthoringDocument['strokes'][number] {
  return {
    id: 't007-clean-road',
    geometry: [makeLineSegment(0, 0, 0, 0, 24)],
    templateSpans: [{ templateId: 't007-two-way', s: 0 }],
  }
}
