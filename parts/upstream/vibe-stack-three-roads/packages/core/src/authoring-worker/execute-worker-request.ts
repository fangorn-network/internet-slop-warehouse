import { applyRoadCommand, previewRoadCommand } from '../authoring-session/road-authoring-session.ts'
import { compileAuthoringRegion } from '../incremental-compilation/compile-authoring-region.ts'
import type { RoadAuthoringWorkerRequest, RoadAuthoringWorkerResponse } from './worker-protocol.ts'

/** Pure structured-clone-compatible worker handler. Transport and scheduling stay editor-owned. */
export function executeRoadAuthoringWorkerRequest(
  request: RoadAuthoringWorkerRequest,
): RoadAuthoringWorkerResponse {
  try {
    if (request.kind === 'preview-command') {
      return { id: request.id, ok: true, kind: request.kind, result: previewRoadCommand(request.session, request.command, request.options) }
    }
    if (request.kind === 'apply-command') {
      return { id: request.id, ok: true, kind: request.kind, result: applyRoadCommand(request.session, request.command) }
    }
    return {
      id: request.id,
      ok: true,
      kind: request.kind,
      result: compileAuthoringRegion(request.session, request.dirtySourceIds, request.options),
    }
  } catch (error) {
    return {
      id: request.id,
      ok: false,
      kind: request.kind,
      error: { name: error instanceof Error ? error.name : 'Error', message: error instanceof Error ? error.message : String(error) },
    }
  }
}
