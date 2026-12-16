import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { buildT081RampGeometry, T081_LAYOUT } from './service-area-layout.ts'

const FLAT = [{ s: 0, a: 0, b: 0, c: 0, d: 0 }]
const SERVICE_ROUTING = { throughTraffic: 'destination-only', destinationZoneId: 't081-service-area' } as const

export function addT081Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const ramps = buildT081RampGeometry()
  let next = addRoadStroke(document, {
    id: 'mainline-in',
    name: 'T081 Motorway service-area approach',
    geometry: [makeLineSegment(0, 0, 0, 0, T081_LAYOUT.mainlineInLength)],
    elevation: FLAT,
    templateSpans: [{ templateId: 't081-mainline-approach', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'mainline-in', {
    templateId: 't081-mainline-deceleration',
    s: T081_LAYOUT.decelerationStart,
    transitionLength: T081_LAYOUT.motorwayTaperLength,
  })
  next = addRoadStroke(next, {
    id: 'mainline-middle',
    name: 'T081 Motorway alongside service area',
    geometry: [makeLineSegment(0, T081_LAYOUT.entranceTerminalX, 0, 0, T081_LAYOUT.mainlineMiddleLength)],
    elevation: FLAT,
    templateSpans: [{ templateId: 't081-mainline-gore-core', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'mainline-middle', {
    templateId: 't081-mainline-middle',
    s: T081_LAYOUT.goreShoulderInset,
    transitionLength: T081_LAYOUT.goreShoulderTaperLength,
  })
  next = addRoadTemplateSpan(next, 'mainline-middle', {
    templateId: 't081-mainline-gore-core',
    s: T081_LAYOUT.middleShoulderCloseStart,
    transitionLength: T081_LAYOUT.goreShoulderTaperLength,
  })
  next = addRoadStroke(next, {
    id: 'mainline-out',
    name: 'T081 Motorway after service-area merge',
    geometry: [makeLineSegment(0, T081_LAYOUT.exitTerminalX, 0, 0, T081_LAYOUT.mainlineOutLength)],
    elevation: FLAT,
    templateSpans: [{ templateId: 't081-mainline-acceleration', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'mainline-out', {
    templateId: 't081-mainline-approach',
    s: T081_LAYOUT.accelerationPlateau,
    transitionLength: T081_LAYOUT.motorwayTaperLength,
  })
  next = addRoadStroke(next, {
    id: 'service-entrance-ramp',
    name: 'T081 separated service-area entrance ramp',
    routing: SERVICE_ROUTING,
    geometry: ramps.entrance,
    elevation: FLAT,
    links: { successor: { roadId: 'service-road', contactPoint: 'start', requiredContinuity: 'g2' } },
    templateSpans: [{ templateId: 't081-entrance-ramp', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'service-road',
    name: 'T081 non-through one-way service road',
    routing: SERVICE_ROUTING,
    geometry: [makeLineSegment(
      0,
      T081_LAYOUT.serviceRoadStartX,
      -T081_LAYOUT.serviceRoadOffset,
      0,
      T081_LAYOUT.serviceRoadLength,
    )],
    elevation: FLAT,
    links: { successor: { roadId: 'service-exit-ramp', contactPoint: 'start', requiredContinuity: 'g2' } },
    templateSpans: [{ templateId: 't081-service-contact', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'service-road', {
    templateId: 't081-service-parking',
    s: T081_LAYOUT.serviceParkingOpen,
    transitionLength: T081_LAYOUT.serviceParkingTaperLength,
  })
  next = addRoadTemplateSpan(next, 'service-road', {
    templateId: 't081-service-contact',
    s: T081_LAYOUT.serviceParkingCloseStart,
    transitionLength: T081_LAYOUT.serviceParkingTaperLength,
  })
  return addRoadStroke(next, {
    id: 'service-exit-ramp',
    name: 'T081 separated service-area exit ramp',
    routing: SERVICE_ROUTING,
    geometry: ramps.exit,
    elevation: FLAT,
    templateSpans: [{ templateId: 't081-exit-ramp', s: 0 }],
  })
}
