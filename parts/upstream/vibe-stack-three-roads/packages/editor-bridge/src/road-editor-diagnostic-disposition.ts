import { isInteractiveRoadAdvisoryCode } from '@three-roads/core'

export type RoadEditorDiagnosticDisposition =
  | "advisory"
  | "auto-repair"
  | "blocking"
  | "internal"
  | "unknown"

export interface RoadEditorDiagnosticDispositionInput {
  severity: "error" | "warning"
  code: string
  message: string
}

/**
 * Product policy for failures that can reach exact road-authoring compilation.
 *
 * The core is intentionally stricter than the editor: it validates canonical
 * source documents, imports, and generated topology. The editor must decide
 * who owns recovery before presenting one of those diagnostics to a builder.
 * An unmatched code is deliberately `unknown`, never silently user-blaming.
 */
export function roadEditorDiagnosticDisposition(
  diagnostic: RoadEditorDiagnosticDispositionInput,
): RoadEditorDiagnosticDisposition {
  if (diagnostic.severity === "warning") return "advisory"

  const { code, message } = diagnostic
  if (code === "compilation-failed") return thrownCompilationDisposition(message)
  if (code === "facility-compilation-failed") return "auto-repair"
  if (isAdvisoryDiagnostic(code)) return "advisory"
  if (isInternalDiagnostic(code)) return "internal"
  if (isAutomaticallyRepairableDiagnostic(code)) return "auto-repair"
  if (isBlockingDiagnostic(code)) return "blocking"
  return "unknown"
}

function isAdvisoryDiagnostic(code: string): boolean {
  return isInteractiveRoadAdvisoryCode(code)
    || code.startsWith("template-design-")
    || code.startsWith("template-maximum-")
    || code === "automatic-node-covered"
}

/** Failures the editor owns by fitting, clipping, remapping, or falling back. */
function isAutomaticallyRepairableDiagnostic(code: string): boolean {
  return code === "automatic-crossing-requires-split"
    || code === "automatic-node-lane-roles"
    || code === "center-lane-width"
    || code === "connector-object-overlap"
    || code === "connector-lane-marking-width"
    || code === "direct-junction-contact-curvature"
    || code === "direct-junction-contact-grade"
    || code === "direct-junction-contact-heading"
    || code === "direct-junction-contact-roll"
    || code === "direct-junction-contact-width"
    || code === "direct-junction-link-distance"
    || code === "direct-road-contact-curvature"
    || code === "direct-road-contact-grade"
    || code === "direct-road-contact-heading"
    || code === "direct-road-contact-position"
    || code === "direct-road-contact-roll"
    || code === "direct-road-lane-coverage"
    || code === "grade-separation-insufficient-clearance"
    || code === "junction-elevation-mismatch"
    || code === "junction-compatible-interaction-conflict"
    || code === "junction-compatible-stream-conflict"
    || code === "junction-connector-corridor-geometry-conflict"
    || code === "junction-connector-corridor-minimum-radius"
    // The node stays connected: its surface takes over the movement whose
    // connector would not mesh. Quality drops, so it is worth reporting, but
    // the fallback is the recovery and the builder has nothing to fix.
    || code === "junction-connector-unmaterialized"
    || code === "junction-connecting-s-out-of-range"
    || code === "junction-group-member-count"
    || code === "junction-incoming-s-out-of-range"
    || code === "junction-interactions-kind"
    || code === "junction-interaction-control-none"
    || code === "junction-interaction-control-superfluous"
    || code === "junction-interaction-control-unresolved"
    || code === "junction-interaction-dynamic-priority"
    || code === "junction-interaction-fixed-priority-members"
    || code === "junction-interaction-priority-member"
    || code === "junction-interaction-priority-mirror"
    || code === "junction-interaction-signal-reference"
    || code === "junction-interaction-zipper-kind"
    || code === "junction-lane-continuation-direction"
    || code === "junction-lane-continuation-minimum-radius"
    || code === "junction-lane-continuation-role-missing"
    || code === "junction-maneuver-conflict-envelope-width"
    || code === "junction-maneuver-lane-role-missing"
    || code === "junction-maneuver-minimum-radius"
    || code === "junction-surface-elevation-invalid"
    || code === "junction-surface-elevation-kind"
    || code === "junction-port-station-out-of-range"
    || code === "junction-port-s-out-of-range"
    || code === "lane-height-step"
    || code === "lane-level-order"
    || code === "lane-link-s-out-of-range"
    || code === "lane-marking-outside-section"
    || code === "lane-marking-range"
    || code === "lane-section-order"
    || code === "lane-section-out-of-range"
    || code === "lane-section-start"
    || code === "lane-width-out-of-range"
    || code === "lane-width-start"
    || code === "negative-lane-width"
    || code === "negative-sampled-lane-width"
    || code === "non-virtual-junction-range"
    || code === "object-allowed-lane-types-empty"
    || code === "object-barrier-access-invalid"
    || code === "reference-line-crossing-without-junction"
    || code === "stroke-link-role-coverage"
    || code === "superelevation-out-of-range"
    || code === "transition-taper-too-short"
    || code === "virtual-junction-contact-station"
    || code === "virtual-junction-not-flat"
    || code === "virtual-junction-range-invalid"
    || code === "virtual-junction-range-missing"
    || code === "zero-width-lane"
    || code.startsWith("junction-area-marking-")
    || code.startsWith("junction-control-")
    || code.startsWith("junction-interaction-")
    || code.startsWith("junction-lane-continuation-")
    || code.startsWith("junction-maneuver-")
    || code.startsWith("junction-marking-")
    || code.startsWith("junction-signal-")
    || code.startsWith("junction-stream-")
    || code.startsWith("junction-surface-")
    || code.startsWith("junction-terminal-protection-")
    || code.startsWith("weaving-")
    || isEditableAttachmentDiagnostic(code)
    || isEditableLaneDiagnostic(code)
    || isEditableTemplateDiagnostic(code)
    || isEditableTrafficDiagnostic(code)
}

function isEditableAttachmentDiagnostic(code: string): boolean {
  if (code.startsWith("road-structure-")) {
    return code !== "road-structure-road-missing"
      && code !== "road-structure-clearance-mismatch"
  }
  if (code.startsWith("road-surface-elevation-")) {
    return code !== "road-surface-elevation-road-missing"
  }
  if (code.startsWith("roadside-feature-")) {
    return code !== "roadside-feature-road-missing"
  }
  return code.startsWith("road-object-")
    && code !== "road-object-structure-missing"
    && code !== "road-object-structure-road-mismatch"
}

function isEditableLaneDiagnostic(code: string): boolean {
  return code.startsWith("lane-operation-")
    || code.startsWith("object-lane-")
    || code.startsWith("object-station-")
    || code.startsWith("marking-lane-")
    || code.startsWith("marking-station-")
    || code.startsWith("parking-")
    || code === "transition-lane-id-collision"
}

function isEditableTemplateDiagnostic(code: string): boolean {
  return code === "duplicate-template-lane-role"
    || code === "non-consecutive-template-lane-order"
    || code.startsWith("template-lane-")
    || code.startsWith("template-span-")
    || code.startsWith("template-transition-")
}

function isEditableTrafficDiagnostic(code: string): boolean {
  return code.startsWith("traffic-regulation-")
    || code.startsWith("maximum-speed-")
    || code.startsWith("road-marking-")
    || code.startsWith("road-routing-")
}

/** Only an explicit expert pin currently has authority to stop auto-fit. */
function isBlockingDiagnostic(code: string): boolean {
  return code === "pinned-constraint-conflict"
}

/**
 * Canonical/source consistency failures are system faults in the editor. They
 * remain strict in the road kernel but must never be phrased as a builder mistake.
 */
function isInternalDiagnostic(code: string): boolean {
  const repairableMissingTarget = code.endsWith("-role-missing")
    || code === "virtual-junction-range-missing"
  return code.startsWith("physical-")
    || code.startsWith("connector-contact-")
    || code.startsWith("junction-connector-geometry-")
    || code === "conflict-zone-stream-owner"
    || code === "connector-lane-marking-id"
    || code === "crossing-junction-stream-count"
    || code === "empty-stroke-geometry"
    || code === "junction-connector-corridor-kind"
    || code === "junction-connector-corridor-member-count"
    || code === "junction-connector-corridor-member-reused"
    || code === "junction-connector-corridor-ports"
    || code === "junction-connector-policy-kind"
    || code === "junction-object-polygon"
    || code === "stroke-link-self-reference"
    || code.includes("-duplicate-")
    || code.startsWith("duplicate-")
    || code.endsWith("-duplicate")
    || !repairableMissingTarget && code.startsWith("missing-")
    || !repairableMissingTarget && code.endsWith("-missing")
    || !repairableMissingTarget && code.includes("-missing-")
    || code.endsWith("-mismatch")
    || code.includes("-mismatch-")
    || code.endsWith("-stale")
    || code.endsWith("-ambiguous")
    || code.endsWith("-collision")
    || code === "empty-reference-line"
    || code === "ambiguous-road-predecessor"
    || code === "ambiguous-road-successor"
    || code === "invalid-geometry-length"
    || code === "invalid-conflict-zone"
    || code === "island-polygon-invalid"
    || code === "network-object-polygon"
    || code === "virtual-junction-non-main-branch"
    || code === "non-consecutive-lane-ids"
    || code === "reference-line-gap"
    || code === "reference-line-heading-discontinuity"
    || code === "reference-line-position-discontinuity"
    || code === "reference-line-start"
    || code === "road-length-mismatch"
    || code === "unsupported-pinned-constraint"
}

function thrownCompilationDisposition(message: string): RoadEditorDiagnosticDisposition {
  if (/(?:No simple connector satisfies minimum radius|materialized \d+ of \d+ required connector roads|too short for a .+ junction portal setback)/i.test(message)) {
    return "auto-repair"
  }
  if (/Roundabout .+(?:radius|gap|separation|clearance|no room|too small|throat)/i.test(message)) {
    return "auto-repair"
  }
  if (/(?:lane role absent|cannot resolve lane role|has no (?:compiled )?lane (?:for )?role|stroke-link-role-coverage)/i.test(message)) {
    return "auto-repair"
  }
  if (/pinned .+ cannot|conflicts? with (?:a )?pinned/i.test(message)) return "blocking"
  return "internal"
}
