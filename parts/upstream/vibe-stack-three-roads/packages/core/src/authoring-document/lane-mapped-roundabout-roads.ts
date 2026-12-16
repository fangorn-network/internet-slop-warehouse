import { makeArcSegment, makeLineSegment } from '../geometry/reference-line.ts'
import { addRoadStroke } from './document-commands.ts'
import type { RoadAuthoringDocument } from './document.ts'
import { roundaboutAngleAfter } from './lane-mapped-roundabout-angles.ts'
import type { LaneMappedRoundaboutDesign } from './lane-mapped-roundabout-design.ts'
import type {
  CreateLaneMappedRoundaboutSpec,
  LaneMappedRoundaboutArmSpec,
} from './lane-mapped-roundabout-types.ts'

export function addLaneMappedRoundaboutRoads(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
  arms: LaneMappedRoundaboutArmSpec[],
  design: LaneMappedRoundaboutDesign,
  ringIds: string[],
): RoadAuthoringDocument {
  let next = addRingRoads(document, spec, arms, design, ringIds)
  next = addApproachRoads(next, spec, arms, design)
  return next
}

function addRingRoads(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
  arms: LaneMappedRoundaboutArmSpec[],
  design: LaneMappedRoundaboutDesign,
  ringIds: string[],
): RoadAuthoringDocument {
  let next = document
  for (let index = 0; index < arms.length; index++) {
    const current = arms[index]
    const following = arms[(index + 1) % arms.length]
    const startAngle = current.angle + design.gapAngle * 0.5
    const endAngle = roundaboutAngleAfter(
      following.angle - design.gapAngle * 0.5,
      startAngle,
    )
    next = addRoadStroke(next, {
      id: ringIds[index],
      name: `${spec.name ?? spec.id} ring ${index + 1}`,
      geometry: [makeArcSegment(
        0,
        spec.center.x + Math.cos(startAngle) * spec.referenceRadius,
        spec.center.y + Math.sin(startAngle) * spec.referenceRadius,
        startAngle + Math.PI / 2,
        spec.referenceRadius * (endAngle - startAngle),
        1 / spec.referenceRadius,
      )],
      templateSpans: [{ templateId: spec.ringTemplateId, s: 0 }],
    })
  }
  return next
}

function addApproachRoads(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
  arms: LaneMappedRoundaboutArmSpec[],
  design: LaneMappedRoundaboutDesign,
): RoadAuthoringDocument {
  let next = document
  for (const arm of arms) {
    const endRadius = spec.referenceRadius + design.approachSetback
    const startRadius = endRadius + design.approachLength
    next = addRoadStroke(next, {
      id: arm.roadId,
      name: `${spec.name ?? spec.id} ${arm.key} approach`,
      geometry: [makeLineSegment(
        0,
        spec.center.x + Math.cos(arm.angle) * startRadius,
        spec.center.y + Math.sin(arm.angle) * startRadius,
        arm.angle + Math.PI,
        design.approachLength,
      )],
      templateSpans: [{ templateId: arm.templateId, s: 0 }],
    })
  }
  return next
}
