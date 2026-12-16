import type {
  PreviewRoadCommandOptions,
  RoadAuthoringSession,
  RoadCommand,
  RoadCommandPreview,
  RoadCommandResult,
} from '../authoring-session/session-types.ts'
import type { CompileAuthoringRegionOptions, IncrementalRoadCompilation } from '../incremental-compilation/incremental-compilation-types.ts'

export type RoadAuthoringWorkerRequest =
  | { id: string; kind: 'preview-command'; session: RoadAuthoringSession; command: RoadCommand; options?: PreviewRoadCommandOptions }
  | { id: string; kind: 'apply-command'; session: RoadAuthoringSession; command: RoadCommand }
  | { id: string; kind: 'compile-region'; session: RoadAuthoringSession; dirtySourceIds: string[]; options?: CompileAuthoringRegionOptions }

export type RoadAuthoringWorkerResponse =
  | { id: string; ok: true; kind: 'preview-command'; result: RoadCommandPreview }
  | { id: string; ok: true; kind: 'apply-command'; result: RoadCommandResult }
  | { id: string; ok: true; kind: 'compile-region'; result: IncrementalRoadCompilation }
  | { id: string; ok: false; kind: RoadAuthoringWorkerRequest['kind']; error: { name: string; message: string } }
