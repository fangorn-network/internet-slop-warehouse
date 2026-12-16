import type { ConflictZone, LaneMarking, LaneType, Point2, Road, RoadMarking, RoadNetwork, RoadObject } from '../model.ts'
import { sampleLaneBoundaries, sampleLaneCenterline, sampleLaneCenterlines, sampleLanePolygons, sampleLaneSectionBoundary, sampleRoadEnvelope } from '../lanes/lane-geometry.ts'
import { laneTravelSign } from '../lanes/lane-contact.ts'
import { sampleRoadReference, stToWorld } from '../geometry/reference-line.ts'
import { roadElevationAt, roadSuperelevationAt } from '../geometry/elevation.ts'
import { formatNumber } from '../geometry/math.ts'
import { roadObjectFootprintsWorld } from '../geometry/road-object-footprint.ts'
import { inferConflictZones } from '../topology/conflict-zones.ts'
import type { JunctionAssemblySurface } from '../topology/junction-assembly-surfaces.ts'
import type { JunctionMovementSurface } from '../topology/junction-movement-surfaces.ts'
import { inferJunctionPortals, type JunctionPortal } from '../topology/junction-portals.ts'
import type { JunctionSurface } from '../topology/junction-surfaces.ts'
import { junctionSurfacesForRoad } from '../topology/junction-surface-geometry.ts'
import { buildLaneGraph } from '../topology/lane-graph.ts'
import { clipPathByJunctionSurfaces, type ClippedPathSegment } from '../topology/path-clipping.ts'
import { inferLaneSurfacePatches, inferRoadSurfacePatches, type LaneSurfacePatch, type RoadSurfacePatch, type SurfacePatch } from '../topology/surface-patches.ts'
import { validateRoadNetwork } from '../validation/validation.ts'
import { tessellateJunctionPhysicalTopology } from '../topology/junction-topology-tessellation.ts'
import { buildRoadPhysicalTopology, type RoadPhysicalTopology } from '../topology/physical-topology.ts'
import { svgRenderPresetOptions, type SvgRenderPreset } from './svg-render-presets.ts'
import { buildGradeSeparationDeckEvidence, type GradeSeparationDeckEvidence } from './grade-separation-deck.ts'
import { buildWeavingSectionEvidence } from './weaving-section.ts'
import { buildRoadStructureEvidence } from './road-structure.ts'
import { buildTrafficManagementEvidence } from './traffic-management.ts'
import { buildRoadsideFeatureEvidence } from './roadside-feature.ts'
import { svgSurfacePalette, type SvgSurfacePalette, type SvgSurfacePaletteId } from './svg-surface-palette.ts'

export interface SvgLayerOptions {
  referenceLines?: boolean
  laneBoundaries?: boolean
  connectorRoads?: boolean
  laneLinks?: boolean
  laneCenterlines?: boolean
  laneSurfaces?: boolean
  roadSurfaces?: boolean
  junctionSurfaces?: boolean
  junctionAssemblies?: boolean
  junctionAssemblyDetails?: boolean
  junctionMovementSurfaces?: boolean
  junctionPortals?: boolean
  junctionStreams?: boolean
  conflictZones?: boolean
  markings?: boolean
  islands?: boolean
  objects?: boolean
  elevationLabels?: boolean
  gradeSeparations?: boolean
  weavingSections?: boolean
  roadStructures?: boolean
  trafficManagement?: boolean
  roadsideFeatures?: boolean
}

export interface SvgRenderOptions {
  step?: number
  padding?: number
  strokeScale?: number
  includeValidation?: boolean
  inferConflictZones?: boolean
  preset?: SvgRenderPreset
  layers?: SvgLayerOptions
  /** Canonical non-sampled surface ownership from the compiler. */
  physicalTopology?: RoadPhysicalTopology
  /** Draw debug outlines around individual tessellation owners. */
  surfaceOutlines?: boolean
  /** `material` produces the clean, high-contrast road presentation used by the base preset. */
  surfacePalette?: SvgSurfacePaletteId
  /** Optional engineering viewport in world coordinates. */
  viewBox?: { minX: number; minY: number; width: number; height: number }
}

export function renderRoadNetworkSvg(network: RoadNetwork, options: SvgRenderOptions = {}): string {
  const presetOptions = options.preset ? svgRenderPresetOptions(options.preset) : {}
  const step = options.step ?? presetOptions.step ?? 4
  const padding = options.padding ?? presetOptions.padding ?? 8
  const strokeScale = options.strokeScale ?? presetOptions.strokeScale ?? 1
  const includeValidation = options.includeValidation ?? presetOptions.includeValidation ?? false
  const inferConflictZoneLayer = options.inferConflictZones ?? presetOptions.inferConflictZones ?? true
  const surfaceOutlines = options.surfaceOutlines ?? presetOptions.surfaceOutlines ?? true
  const palette = svgSurfacePalette(options.surfacePalette ?? presetOptions.surfacePalette ?? 'engineering')
  const layers = {
    referenceLines: true,
    laneBoundaries: true,
    connectorRoads: true,
    laneLinks: true,
    laneCenterlines: false,
    laneSurfaces: true,
    roadSurfaces: true,
    junctionSurfaces: true,
    junctionAssemblies: true,
    junctionAssemblyDetails: true,
    junctionMovementSurfaces: true,
    junctionPortals: true,
    junctionStreams: true,
    conflictZones: true,
    markings: true,
    islands: true,
    objects: true,
    elevationLabels: true,
    gradeSeparations: true,
    weavingSections: true,
    roadStructures: true,
    trafficManagement: true,
    roadsideFeatures: true,
    ...presetOptions.layers,
    ...options.layers,
  }
  const physicalTopology = options.physicalTopology ?? buildRoadPhysicalTopology(network)
  const gradeSeparationDecks = layers.gradeSeparations
    ? buildGradeSeparationDeckEvidence(
      network,
      physicalTopology.gradeSeparations ?? network.gradeSeparations ?? [],
      step,
    )
    : []
  const weavingSections = layers.weavingSections
    ? buildWeavingSectionEvidence(network, physicalTopology.weavingSections, step)
    : []
  const roadStructures = layers.roadStructures
    ? buildRoadStructureEvidence(network, physicalTopology.roadStructures, step)
    : []
  const roadsideFeatures = layers.roadsideFeatures
    ? buildRoadsideFeatureEvidence(network, physicalTopology.roadsideFeatures ?? [], step)
    : []
  const trafficManagement = layers.trafficManagement
    ? buildTrafficManagementEvidence(network, step)
    : { closedLanes: [], temporaryRoads: [] }
  const junctionTessellation = tessellateJunctionPhysicalTopology(network, physicalTopology, { step })
  const junctionLaneTypes = physicalJunctionLaneTypes(physicalTopology)
  const junctionSurfaces = junctionTessellation.junctionSurfaces
  const junctionPortals = inferJunctionPortals(network, { step, junctionSurfaces })
  const junctionMovementSurfaces = junctionTessellation.movementSurfaces
  const junctionAssemblySurfaces = junctionTessellation.assemblySurfaces
  const junctionOwnedRoadIds = new Set(layers.junctionAssemblies
    ? physicalTopology.junctions.flatMap((junction) => junction.movements.map((movement) => movement.connectorRoadId))
    : [])
  const crossingJunctionIds = new Set(network.junctions
    .filter((junction) => junction.kind === 'crossing')
    .map((junction) => junction.id))
  const pavementCutouts = layers.junctionAssemblies
    ? junctionSurfaces.filter((surface) => !crossingJunctionIds.has(surface.junctionId))
    : []
  const roadSurfacePatches = inferRoadSurfacePatches(network, { step, junctionSurfaces: pavementCutouts, excludedRoadIds: junctionOwnedRoadIds })
  const laneSurfacePatches = inferLaneSurfacePatches(network, { step, junctionSurfaces: pavementCutouts, excludedRoadIds: junctionOwnedRoadIds })
  const allPoints = collectPoints(network, step, junctionSurfaces, junctionPortals, junctionMovementSurfaces, junctionAssemblySurfaces, roadSurfacePatches, laneSurfacePatches, [
    ...gradeSeparationDecks.flatMap((deck) => [...deck.polygon, deck.labelPoint]),
    ...weavingSections.flatMap((weaving) => weaving.polygon),
    ...roadStructures.flatMap((structure) => structure.polygon),
    ...roadsideFeatures.flatMap((feature) => [feature.polygon, ...feature.detailLines].flat()),
  ])
  const bounds = options.viewBox ?? computeBounds(allPoints, padding)
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${formatNumber(bounds.minX)} ${formatNumber(bounds.minY)} ${formatNumber(bounds.width)} ${formatNumber(bounds.height)}" fill="none">`,
    `<title>${escapeXml(network.name ?? network.id)}</title>`,
    `<style>.road-structure{fill:#94a3b8;fill-opacity:.55;stroke:#334155}.tunnel-portal{stroke:#1e293b}.road-surface{fill:${palette.roadSurface};stroke:${palette.roadEdge}}.junction-surface{fill:none;stroke:#475569;stroke-dasharray:1.5 1}.junction-assembly{fill:${palette.roadSurface};fill-opacity:1;stroke:${palette.roadEdge}}.raised-table{fill:#d6b98c;fill-opacity:.38;stroke:#8a6a3e}.junction-assembly-part{fill-opacity:.6;stroke:#64748b;stroke-opacity:.28}.junction-lane-patch{fill:none;stroke:#0284c7}.junction-movement{fill-opacity:.28;stroke:#0ea5e9;stroke-opacity:.55}.junction-continuation{fill-opacity:.35;stroke:#a855f7;stroke-opacity:.75}.portal{stroke:#0f766e}.portal-point{fill:#0f766e;stroke:none}.junction-stream{stroke:#db2777}.lane-surface{stroke:none;fill-opacity:${palette.laneOpacity}}.reference{stroke:#1d4ed8}.lane-boundary{stroke:#111827}.lane-center{stroke:#16a34a}.connector{stroke:#7c3aed}.lane-link{stroke:#0891b2}.conflict{fill:#f97316;fill-opacity:.22;stroke:#ea580c}.weaving-section{fill:#f59e0b;fill-opacity:.16;stroke:#b45309;stroke-dasharray:2 1}.temporary-road{fill:#f59e0b;fill-opacity:.08;stroke:none}.closed-lane{fill:url(#closed-lane-hatch);stroke:#dc2626}.marking{stroke:var(--marking-color,#fff)}.marking-fill{fill:var(--marking-color,#fff);stroke:none}.hatched{fill:none;stroke:var(--marking-color,#fff)}.island{fill:${palette.island};fill-opacity:${palette.islandOpacity};stroke:${palette.islandEdge}}.platform{fill:${palette.platform};fill-opacity:${palette.platformOpacity};stroke:${palette.platformEdge}}.custom-object{fill:#fbbf24;fill-opacity:.32;stroke:#92400e}.guard-rail{fill:#64748b;fill-opacity:.9;stroke:#1e293b}.traffic-light{fill:#ef4444;stroke:#7f1d1d}.traffic-sign{fill:#f8fafc;stroke:#334155}.bollard{fill:#334155;stroke:none}.parking-bay{fill:none;stroke:#f8fafc}.elev{fill:#7c2d12;font:2.6px monospace}.bank{fill:#164e63;font:2.6px monospace}.diagnostic{fill:#dc2626;font:3px sans-serif}</style>`,
    '<defs><marker id="lane-link-arrow" markerWidth="5" markerHeight="5" refX="4.4" refY="2.5" orient="auto" markerUnits="strokeWidth"><path d="M0 0 L5 2.5 L0 5 Z" fill="#0891b2"/></marker><marker id="stream-arrow" markerWidth="5" markerHeight="5" refX="4.4" refY="2.5" orient="auto" markerUnits="strokeWidth"><path d="M0 0 L5 2.5 L0 5 Z" fill="#db2777"/></marker><pattern id="closed-lane-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#fee2e2" fill-opacity=".7"/><line x1="0" y1="0" x2="0" y2="4" stroke="#dc2626" stroke-width=".45"/></pattern></defs>',
  ]
  if (palette.background) {
    parts.push(`<rect id="canvas-background" x="${formatNumber(bounds.minX)}" y="${formatNumber(bounds.minY)}" width="${formatNumber(bounds.width)}" height="${formatNumber(bounds.height)}" fill="${palette.background}"/>`)
  }

  if (layers.roadsideFeatures && roadsideFeatures.length > 0) {
    parts.push('<style>.roadside-ditch{fill:#86a98f;fill-opacity:.5;stroke:#3f6212}.ditch-bottom{fill:none;stroke:#365314;stroke-dasharray:2 1}.retaining-wall{fill:#9ca3af;stroke:#374151}.wall-face{fill:none;stroke:#111827}</style>')
    parts.push('<g id="roadside-features">')
    for (const evidence of roadsideFeatures) {
      const feature = evidence.feature
      const attrs = `data-roadside-feature-id="${escapeXml(feature.id)}" data-road-id="${escapeXml(feature.roadId)}" data-kind="${feature.kind}" data-lane-role="${escapeXml(feature.laneRole)}" data-side="${feature.side}" data-s-start="${formatNumber(feature.sStart)}" data-s-end="${formatNumber(feature.sEnd)}"`
      if (feature.kind === 'ditch') {
        const dimensions = `data-depth="${formatNumber(feature.depth)}" data-bottom-width="${formatNumber(feature.bottomWidth)}" data-side-slope="${formatNumber(feature.sideSlope)}"`
        parts.push(`<polygon class="roadside-ditch" ${attrs} ${dimensions} points="${pointsAttr(evidence.polygon)}" stroke-width="${formatNumber(0.24 * strokeScale)}"/>`)
        for (const line of evidence.detailLines) parts.push(`<path class="ditch-bottom" ${attrs} d="${pathD(line)}" stroke-width="${formatNumber(0.18 * strokeScale)}"/>`)
      } else {
        const dimensions = `data-face="${feature.face}" data-thickness="${formatNumber(feature.thickness)}" data-height-start="${formatNumber(feature.heightStart)}" data-height-end="${formatNumber(feature.heightEnd)}"`
        parts.push(`<polygon class="retaining-wall" ${attrs} ${dimensions} points="${pointsAttr(evidence.polygon)}" stroke-width="${formatNumber(0.25 * strokeScale)}"/>`)
        for (const line of evidence.detailLines) parts.push(`<path class="wall-face" ${attrs} d="${pathD(line)}" stroke-width="${formatNumber(0.16 * strokeScale)}"/>`)
      }
    }
    parts.push('</g>')
  }
  if (gradeSeparationDecks.length > 0) {
    parts.push('<style>.grade-separation-deck{fill:#cbd5e1;fill-opacity:1;stroke:#334155}.grade-separation-label{fill:#111827;font:1.6px monospace;paint-order:stroke;stroke:#f8fafc;stroke-width:.5px}</style>')
  }

  if (layers.roadStructures && roadStructures.length > 0) {
    parts.push('<g id="road-structures">')
    for (const evidence of roadStructures) {
      const structure = evidence.roadStructure
      const attrs = `data-road-structure-id="${escapeXml(structure.id)}" data-road-id="${escapeXml(structure.roadId)}" data-kind="${structure.kind}" data-s-start="${formatNumber(structure.sStart)}" data-s-end="${formatNumber(structure.sEnd)}" data-deck-t-min="${formatNumber(structure.deckTMin)}" data-deck-t-max="${formatNumber(structure.deckTMax)}" data-structural-thickness="${formatNumber(structure.structuralThickness)}" data-minimum-lateral-clearance="${formatNumber(structure.minimumLateralClearance)}" data-actual-minimum-t="${formatNumber(structure.actualMinimumT)}" data-actual-maximum-t="${formatNumber(structure.actualMaximumT)}" data-actual-minimum-lateral-clearance="${formatNumber(structure.actualMinimumLateralClearance)}"`
      parts.push(`<polygon class="road-structure" ${attrs} points="${pointsAttr(evidence.polygon)}" stroke-width="${formatNumber(0.3 * strokeScale)}"/>`)
    }
    parts.push('</g>')
  }

  if (layers.roadSurfaces) {
    parts.push('<g id="road-surfaces">')
    for (const patch of roadSurfacePatches) {
      parts.push(renderRoadSurfacePatch(patch, strokeScale, surfaceOutlines, palette))
    }
    parts.push('</g>')
  }

  if (layers.laneSurfaces) {
    parts.push('<g id="lane-surfaces">')
    for (const patch of laneSurfacePatches) {
      parts.push(renderLaneSurfacePatch(patch, palette))
    }
    parts.push('</g>')
  }

  if (layers.trafficManagement && (trafficManagement.temporaryRoads.length > 0 || trafficManagement.closedLanes.length > 0)) {
    parts.push('<g id="traffic-management">')
    for (const evidence of trafficManagement.temporaryRoads) {
      parts.push(`<polygon class="temporary-road" data-road-id="${escapeXml(evidence.roadId)}" data-plan-id="${escapeXml(evidence.provenance.planId)}" data-phase-id="${escapeXml(evidence.provenance.phaseId)}" points="${pointsAttr(evidence.polygon)}" stroke-width="${formatNumber(0.3 * strokeScale)}"/>`)
    }
    for (const evidence of trafficManagement.closedLanes) {
      parts.push(`<polygon class="closed-lane" data-road-id="${escapeXml(evidence.roadId)}" data-section-id="${escapeXml(evidence.sectionId)}" data-lane-id="${evidence.laneId}" data-plan-id="${escapeXml(evidence.provenance.planId)}" data-phase-id="${escapeXml(evidence.provenance.phaseId)}" points="${pointsAttr(evidence.polygon)}" stroke-width="${formatNumber(0.25 * strokeScale)}"/>`)
    }
    parts.push('</g>')
  }

  if (layers.roadStructures && roadStructures.some((evidence) => evidence.roadStructure.kind === 'tunnel')) {
    parts.push('<g id="tunnel-portals">')
    for (const evidence of roadStructures.filter((candidate) => candidate.roadStructure.kind === 'tunnel')) {
      const start = evidence.polygon[0]
      const end = evidence.polygon.at(-1)
      if (!start || !end) continue
      parts.push(`<path class="tunnel-portal" data-road-structure-id="${escapeXml(evidence.roadStructure.id)}" data-road-id="${escapeXml(evidence.roadStructure.roadId)}" d="${pathD([start, end])}" stroke-width="${formatNumber(0.75 * strokeScale)}"/>`)
    }
    parts.push('</g>')
  }

  if (layers.weavingSections && weavingSections.length > 0) {
    parts.push('<g id="weaving-sections">')
    for (const evidence of weavingSections) {
      const weaving = evidence.weavingSection
      const throughBandIds = weaving.lanePairs.map((pair) => pair.throughBandId).join(',')
      const weavingBandIds = weaving.lanePairs.map((pair) => pair.weavingBandId).join(',')
      const sharedBoundaryIds = weaving.lanePairs.map((pair) => pair.sharedBoundaryId).join(',')
      parts.push(`<polygon class="weaving-section" data-weaving-section-id="${escapeXml(weaving.id)}" data-road-id="${escapeXml(weaving.roadId)}" data-through-band-ids="${escapeXml(throughBandIds)}" data-weaving-band-ids="${escapeXml(weavingBandIds)}" data-shared-boundary-ids="${escapeXml(sharedBoundaryIds)}" data-entry-junction-id="${escapeXml(weaving.entryJunctionId)}" data-entry-maneuver-id="${escapeXml(weaving.entryManeuverId)}" data-exit-junction-id="${escapeXml(weaving.exitJunctionId)}" data-exit-maneuver-id="${escapeXml(weaving.exitManeuverId)}" data-s-start="${formatNumber(weaving.sStart)}" data-s-end="${formatNumber(weaving.sEnd)}" points="${pointsAttr(evidence.polygon)}" stroke-width="${formatNumber(0.3 * strokeScale)}"/>`)
    }
    parts.push('</g>')
  }

  if (layers.gradeSeparations && gradeSeparationDecks.length > 0) {
    parts.push('<g id="grade-separations">')
    for (const evidence of gradeSeparationDecks) {
      const relation = evidence.gradeSeparation
      const relationIds = evidence.gradeSeparations.map((candidate) => candidate.id)
      const lowerRoadIds = [...new Set(evidence.gradeSeparations.map((candidate) => candidate.lowerRoad.roadId))]
      const minimumClearance = Math.max(...evidence.gradeSeparations.map((candidate) => candidate.minimumClearance))
      const actualClearance = Math.min(...evidence.gradeSeparations.map((candidate) => candidate.actualPavementClearance))
      const structureAttr = relation.structureId ? ` data-road-structure-id="${escapeXml(relation.structureId)}"` : ''
      const attrs = `data-grade-separation-id="${escapeXml(relation.id)}" data-grade-separation-ids="${escapeXml(relationIds.join(','))}"${structureAttr} data-kind="${relation.kind}" data-upper-road-id="${escapeXml(relation.upperRoad.roadId)}" data-upper-s="${formatNumber(relation.upperRoad.s)}" data-lower-road-id="${escapeXml(relation.lowerRoad.roadId)}" data-lower-road-ids="${escapeXml(lowerRoadIds.join(','))}" data-lower-s="${formatNumber(relation.lowerRoad.s)}" data-deck-thickness="${formatNumber(relation.deckThickness)}" data-deck-s-start="${formatNumber(evidence.deckExtent.sStart)}" data-deck-s-end="${formatNumber(evidence.deckExtent.sEnd)}" data-minimum-clearance="${formatNumber(minimumClearance)}" data-actual-pavement-clearance="${formatNumber(actualClearance)}"`
      if (relation.structureId) {
        parts.push(`<g class="grade-separation-relation" ${attrs}></g>`)
      } else {
        parts.push(`<polygon class="grade-separation-deck" ${attrs} points="${pointsAttr(evidence.polygon)}" stroke-width="${formatNumber(0.3 * strokeScale)}"/>`)
      }
      if (layers.elevationLabels) {
        parts.push(`<text class="grade-separation-label" ${attrs} x="${formatNumber(evidence.labelPoint.x + 1)}" y="${formatNumber(evidence.labelPoint.y - 1)}">clearance=${formatNumber(actualClearance)}m</text>`)
      }
    }
    parts.push('</g>')
  }

  if (layers.junctionSurfaces) {
    parts.push('<g id="junction-surfaces">')
    for (const surface of junctionSurfaces) {
      if (surface.patches.length === 0) {
        parts.push(`<polygon class="junction-surface" data-junction-id="${escapeXml(surface.junctionId)}" data-road-ids="${escapeXml(surface.roadIds.join(','))}" points="${pointsAttr(surface.polygon)}" fill="none" stroke-width="${formatNumber(0.28 * strokeScale)}"/>`)
        continue
      }
      for (const patch of surface.patches) {
        parts.push(`<polygon class="junction-surface" data-junction-id="${escapeXml(surface.junctionId)}" data-surface-patch-id="${escapeXml(patch.id)}" data-surface-patch-kind="${escapeXml(patch.kind)}"${patch.connectionId ? ` data-connection-id="${escapeXml(patch.connectionId)}"` : ''}${patch.fromLaneId !== undefined ? ` data-from-lane-id="${patch.fromLaneId}"` : ''}${patch.toLaneId !== undefined ? ` data-to-lane-id="${patch.toLaneId}"` : ''} data-road-ids="${escapeXml(patch.roadIds.join(','))}" points="${pointsAttr(patch.polygon)}" fill="none" stroke-width="${formatNumber(0.28 * strokeScale)}"/>`)
      }
    }
    parts.push('</g>')
  }

  if (layers.junctionAssemblies) {
    parts.push('<g id="junction-assemblies">')
    for (const assembly of junctionAssemblySurfaces) {
      parts.push(renderJunctionAssemblySurface(
        assembly,
        strokeScale,
        layers.junctionAssemblyDetails,
        surfaceOutlines,
        layers.laneSurfaces,
        junctionLaneTypes.get(assembly.junctionId) ?? [],
        palette,
      ))
      const surfaceElevation = network.junctions.find((junction) => junction.id === assembly.junctionId)?.surfaceElevation
      if (surfaceElevation) {
        parts.push(`<path class="raised-table" data-junction-id="${escapeXml(assembly.junctionId)}" data-height="${formatNumber(surfaceElevation.height)}" data-ramp-length="${formatNumber(surfaceElevation.rampLength)}" d="${assemblyPathD(assembly)}" fill-rule="evenodd" stroke-width="${formatNumber(0.16 * strokeScale)}"/>`)
      }
    }
    parts.push('</g>')
  }

  if (layers.junctionMovementSurfaces) {
    parts.push('<g id="junction-movement-surfaces">')
    for (const surface of junctionMovementSurfaces) {
      parts.push(renderJunctionMovementSurface(surface, strokeScale, palette))
    }
    parts.push('</g>')
  }

  if (layers.junctionPortals) {
    parts.push('<g id="junction-portals">')
    for (const portal of junctionPortals) {
      parts.push(renderJunctionPortal(portal, strokeScale))
    }
    parts.push('</g>')
  }

  if (layers.junctionStreams) {
    parts.push('<g id="junction-traffic-streams">')
    for (const junction of network.junctions) {
      for (const stream of junction.trafficStreams ?? []) {
        const road = network.roads.find((candidate) => candidate.id === stream.roadId)
        const section = road?.laneSections.find((candidate) => candidate.id === physicalTopology.junctions
          .find((topology) => topology.junctionId === junction.id)?.trafficStreams
          .find((topologyStream) => topologyStream.sourceStreamId === stream.id)?.sectionId)
        const lane = section?.lanes.find((candidate) => candidate.id === stream.laneId)
        if (!road || !section || !lane) continue
        const sampled = sampleLaneCenterline(road, section, lane.id, stream.sStart, stream.sEnd, step)
        const points = laneTravelSign(lane) < 0 ? [...sampled].reverse() : sampled
        parts.push(`<path class="junction-stream" data-junction-id="${escapeXml(junction.id)}" data-stream-id="${escapeXml(stream.id)}" data-road-id="${escapeXml(stream.roadId)}" data-lane-id="${stream.laneId}" data-movement="${stream.movement}"${stream.contactGroupId ? ` data-contact-group-id="${escapeXml(stream.contactGroupId)}"` : ''} d="${pathD(points)}" marker-end="url(#stream-arrow)" stroke-width="${formatNumber(0.3 * strokeScale)}"/>`)
      }
    }
    parts.push('</g>')
  }

  if (layers.conflictZones) {
    parts.push('<g id="conflict-zones">')
    for (const junction of network.junctions) {
      for (const zone of junction.conflictZones ?? []) {
        const colors = conflictColors(zone.kind)
        const movementInteraction = junction.movementInteractions?.find((candidate) =>
          candidate.conflictZoneIds.includes(zone.id))
        const streamInteraction = junction.streamInteractions?.find((candidate) =>
          candidate.conflictZoneIds.includes(zone.id))
        const control = movementInteraction?.control ?? streamInteraction?.control
        const controlKind = control?.kind
        const controlBasis = control?.kind === 'fixed-priority'
          ? control.basis
          : undefined
        parts.push(`<polygon class="conflict" data-source="authored" data-zone-id="${escapeXml(zone.id)}"${zone.kind ? ` data-conflict-kind="${zone.kind}"` : ''}${controlKind ? ` data-control-kind="${controlKind}"` : ''}${controlBasis ? ` data-control-basis="${controlBasis}"` : ''}${zone.maneuverIds ? ` data-maneuver-ids="${escapeXml(zone.maneuverIds.join(','))}"` : ''}${zone.streamIds ? ` data-stream-ids="${escapeXml(zone.streamIds.join(','))}"` : ''}${zone.priorityManeuverId ? ` data-priority-maneuver-id="${escapeXml(zone.priorityManeuverId)}"` : ''}${zone.priorityStreamId ? ` data-priority-stream-id="${escapeXml(zone.priorityStreamId)}"` : ''} points="${pointsAttr(zone.polygon)}" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="${formatNumber(0.4 * strokeScale)}" style="fill:${colors.fill};stroke:${colors.stroke}"/>`)
      }
    }
    if (inferConflictZoneLayer) {
      for (const zone of inferConflictZones(network, { step })) {
        parts.push(`<polygon class="conflict" data-source="inferred" data-zone-id="${escapeXml(zone.id)}" data-road-ids="${escapeXml(zone.roadIds.join(','))}" points="${pointsAttr(zone.polygon)}" stroke-width="${formatNumber(0.32 * strokeScale)}" stroke-dasharray="1 1"/>`)
      }
    }
    parts.push('</g>')
  }

  if (layers.referenceLines) {
    parts.push('<g id="reference-lines">')
    for (const road of network.roads) {
      const roadJunctionSurfaces = roadPathCutouts(road, junctionSurfaces, gradeSeparationDecks)
      for (const segment of clipPathByJunctionSurfaces(sampleRoadReference(road, { step }), roadJunctionSurfaces)) {
        parts.push(
          `<path class="reference" data-road-id="${escapeXml(road.id)}"${cutoutAttrs(segment)} d="${pathD(segment.points)}" stroke-width="${formatNumber(0.35 * strokeScale)}"/>`,
        )
      }
    }
    parts.push('</g>')
  }

  if (layers.laneBoundaries) {
    parts.push('<g id="lane-boundaries">')
    for (const road of network.roads) {
      const roadJunctionSurfaces = roadPathCutouts(road, junctionSurfaces, gradeSeparationDecks)
      for (const boundary of sampleLaneBoundaries(road, step)) {
        for (const segment of clipPathByJunctionSurfaces(boundary.points, roadJunctionSurfaces)) {
          parts.push(
            `<path class="lane-boundary" data-road-id="${escapeXml(road.id)}" data-section-id="${escapeXml(boundary.sectionId)}" data-lane-id="${boundary.laneId}" data-side="${boundary.side}"${cutoutAttrs(segment)} d="${pathD(segment.points)}" stroke-width="${formatNumber(0.18 * strokeScale)}"/>`,
          )
        }
      }
    }
    parts.push('</g>')
  }

  if (layers.laneCenterlines) {
    parts.push('<g id="lane-centerlines">')
    for (const road of network.roads) {
      const roadJunctionSurfaces = roadPathCutouts(road, junctionSurfaces, gradeSeparationDecks)
      for (const centerline of sampleLaneCenterlines(road, step)) {
        for (const segment of clipPathByJunctionSurfaces(centerline.points, roadJunctionSurfaces)) {
          parts.push(
            `<path class="lane-center" data-road-id="${escapeXml(road.id)}" data-section-id="${escapeXml(centerline.sectionId)}" data-lane-id="${centerline.laneId}"${cutoutAttrs(segment)} d="${pathD(segment.points)}" stroke-width="${formatNumber(0.12 * strokeScale)}" stroke-dasharray="1 2"/>`,
          )
        }
      }
    }
    parts.push('</g>')
  }

  if (layers.connectorRoads) {
    parts.push('<g id="connector-roads">')
    for (const road of network.roads.filter((candidate) => candidate.kind === 'connector')) {
      parts.push(
        `<path class="connector" data-road-id="${escapeXml(road.id)}" data-required-continuity="${road.requiredEndpointContinuity ?? 'g1'}" d="${pathD(sampleRoadReference(road, { step }))}" stroke-width="${formatNumber(0.5 * strokeScale)}" stroke-dasharray="2 1"/>`,
      )
    }
    parts.push('</g>')
  }

  if (layers.laneLinks) {
    parts.push('<g id="lane-links">')
    for (const edge of buildLaneGraph(network).edges.filter((candidate) =>
      candidate.kind === 'junction' || candidate.kind === 'lane-link' || candidate.kind === 'lane-change')) {
      const rangeAttrs = edge.sStart === undefined || edge.sEnd === undefined
        ? ''
        : ` data-s-start="${formatNumber(edge.sStart)}" data-s-end="${formatNumber(edge.sEnd)}"`
      const weavingAttrs = edge.weavingSectionIds?.length
        ? ` data-weaving-section-ids="${escapeXml(edge.weavingSectionIds.join(','))}"`
        : ''
      parts.push(
        `<path class="lane-link" data-edge-kind="${edge.kind}" data-from-road-id="${escapeXml(edge.from.roadId)}" data-from-lane-id="${edge.from.laneId}" data-to-road-id="${escapeXml(edge.to.roadId)}" data-to-lane-id="${edge.to.laneId}"${rangeAttrs}${weavingAttrs} d="${pathD([edge.fromPoint, edge.toPoint])}" stroke-width="${formatNumber(0.18 * strokeScale)}" stroke-dasharray="1 1" marker-end="url(#lane-link-arrow)"/>`,
      )
    }
    parts.push('</g>')
  }

  if (layers.markings) {
    parts.push('<g id="markings">')
    for (const road of network.roads) {
      const roadJunctionSurfaces = roadPathCutouts(road, junctionSurfaces, gradeSeparationDecks)
      for (const marking of road.markings ?? []) {
        parts.push(...renderRoadMarking(road, marking, step, strokeScale))
      }
      const corridor = physicalTopology.corridors.find((candidate) => candidate.roadId === road.id)
      for (const corridorSection of corridor?.sections ?? []) {
        const section = road.laneSections.find((candidate) => candidate.id === corridorSection.sectionId)
        if (!section) continue
        for (const physicalBoundary of corridorSection.boundaries) {
          for (const marking of physicalBoundary.markings) {
            const markingStart = Math.max(corridorSection.sStart, marking.sStart ?? corridorSection.sStart)
            const markingEnd = Math.min(corridorSection.sEnd, marking.sEnd ?? corridorSection.sEnd)
            if (markingEnd <= markingStart) continue
            const boundary = sampleLaneSectionBoundary(road, section, physicalBoundary.ordinal, markingStart, markingEnd, step)
            for (const segment of clipPathByJunctionSurfaces(boundary, roadJunctionSurfaces)) {
              const color = markingColor(marking.color)
              parts.push(`<path class="marking" data-road-id="${escapeXml(road.id)}" data-section-id="${escapeXml(section.id)}" data-boundary-id="${escapeXml(physicalBoundary.id)}" data-boundary-ordinal="${physicalBoundary.ordinal}" data-marking-kind="${escapeXml(marking.kind)}" data-marking-color="${escapeXml(marking.color ?? 'white')}" style="--marking-color:${color};stroke:${color}"${cutoutAttrs(segment)} d="${pathD(segment.points)}" stroke-width="${formatNumber((marking.width ?? 0.15) * strokeScale)}"${laneMarkingDash(marking.kind)}/>`)
            }
          }
        }
      }
    }
    parts.push('</g>')
  }

  if (layers.islands) {
    parts.push('<g id="islands">')
    for (const road of network.roads) {
      for (const object of road.objects ?? []) {
        if (object.kind !== 'island' && object.kind !== 'platform') continue
        const polygon = object.polygon ?? objectFootprint(road, object)
        if (!polygon) continue
        const cssClass = object.kind === 'platform' ? 'platform' : 'island'
        parts.push(`<polygon class="${cssClass}" data-road-id="${escapeXml(road.id)}" data-object-id="${escapeXml(object.id)}" data-object-kind="${object.kind}" points="${pointsAttr(polygon)}" stroke-width="${formatNumber(0.2 * strokeScale)}"/>`)
      }
    }
    for (const object of network.objects ?? []) {
      if ((object.kind !== 'island' && object.kind !== 'platform') || !object.polygon) continue
      const cssClass = object.kind === 'platform' ? 'platform' : 'island'
      parts.push(`<polygon class="${cssClass}" data-junction-id="${escapeXml(object.junctionId ?? '')}" data-object-id="${escapeXml(object.id)}" data-object-kind="${object.kind}" points="${pointsAttr(object.polygon)}" stroke-width="${formatNumber(0.2 * strokeScale)}"/>`)
    }
    parts.push('</g>')
  }

  if (layers.objects) {
    parts.push('<g id="objects">')
    for (const road of network.roads) {
      for (const object of road.objects ?? []) {
        parts.push(...renderRoadObject(road, object, strokeScale))
      }
    }
    parts.push('</g>')
  }

  if (layers.elevationLabels && network.roads.some((road) => road.elevation?.length || road.superelevation?.length)) {
    parts.push('<g id="elevation-labels">')
    for (const road of network.roads) {
      if (!road.elevation?.length && !road.superelevation?.length) continue
      for (const s of profileLabelStations(road)) {
        const point = stToWorld(road.referenceLine, s, 0)
        if (road.elevation?.length) {
          const z = roadElevationAt(road, s)
          parts.push(`<text class="elev" data-road-id="${escapeXml(road.id)}" data-s="${formatNumber(s)}" x="${formatNumber(point.x)}" y="${formatNumber(point.y)}">z=${formatNumber(z)}</text>`)
        }
        if (road.superelevation?.length) {
          const bank = roadSuperelevationAt(road, s)
          parts.push(`<text class="bank" data-road-id="${escapeXml(road.id)}" data-s="${formatNumber(s)}" x="${formatNumber(point.x)}" y="${formatNumber(point.y + 3)}">bank=${formatNumber(bank)}</text>`)
        }
      }
    }
    parts.push('</g>')
  }

  if (includeValidation) {
    const validation = validateRoadNetwork(network)
    parts.push('<g id="validation">')
    validation.diagnostics.forEach((diagnostic, index) => {
      parts.push(`<text class="diagnostic" x="${formatNumber(bounds.minX + padding)}" y="${formatNumber(bounds.minY + padding + index * 4)}">${escapeXml(diagnostic.code)}</text>`)
    })
    parts.push('</g>')
  }

  parts.push('</svg>')
  return parts.join('')
}

function conflictColors(kind: ConflictZone['kind']): { fill: string; stroke: string } {
  if (kind === 'merge') return { fill: '#22c55e', stroke: '#15803d' }
  if (kind === 'diverge') return { fill: '#38bdf8', stroke: '#0284c7' }
  return { fill: '#f97316', stroke: '#ea580c' }
}

function profileLabelStations(road: Road): number[] {
  return [...new Set([
    0,
    road.length,
    ...(road.elevation ?? []).map((record) => record.s),
    ...(road.superelevation ?? []).map((record) => record.s),
  ].map((s) => formatNumber(Math.max(0, Math.min(road.length, s)))))]
    .map(Number)
    .sort((a, b) => a - b)
}

function collectPoints(
  network: RoadNetwork,
  step: number,
  junctionSurfaces: JunctionSurface[],
  junctionPortals: JunctionPortal[],
  junctionMovementSurfaces: JunctionMovementSurface[],
  junctionAssemblySurfaces: JunctionAssemblySurface[],
  roadSurfacePatches: RoadSurfacePatch[],
  laneSurfacePatches: LaneSurfacePatch[],
  gradeSeparationPoints: Point2[],
): Point2[] {
  return [
    ...network.roads.flatMap((road) => sampleRoadReference(road, { step })),
    ...network.roads.flatMap((road) => sampleLaneBoundaries(road, step).flatMap((boundary) => boundary.points)),
    ...network.roads.flatMap((road) => sampleLaneCenterlines(road, step).flatMap((centerline) => centerline.points)),
    ...roadSurfacePatches.flatMap((patch) => [patch.outer, ...patch.holes].flat()),
    ...laneSurfacePatches.flatMap((patch) => [patch.outer, ...patch.holes].flat()),
    ...gradeSeparationPoints,
    ...junctionSurfaces.flatMap((surface) => [surface.polygon, ...surface.patches.map((patch) => patch.polygon)].flat()),
    ...junctionPortals.flatMap((portal) => [portal.center, ...portal.cutLine]),
    ...junctionMovementSurfaces.flatMap((surface) => [...surface.polygon, ...surface.centerline]),
    ...junctionAssemblySurfaces.flatMap((surface) => [
      ...surface.components.flatMap((component) => [component.outer, ...component.holes]),
      ...surface.surfaceParts.map((part) => part.polygon),
    ].flat()),
    ...network.junctions.flatMap((junction) => (junction.conflictZones ?? []).flatMap((zone) => zone.polygon)),
    ...inferConflictZones(network, { step }).flatMap((zone) => zone.polygon),
    ...network.roads.flatMap((road) => (road.objects ?? []).flatMap((object) =>
      object.polygon ?? roadObjectFootprintsWorld(road, object).flat())),
    ...(network.objects ?? []).flatMap((object) => object.polygon ?? []),
    ...network.roads.flatMap((road) => (road.markings ?? []).flatMap((marking) => {
      const bands = markingBands(marking)
      return [
        stToWorld(road.referenceLine, marking.sStart, bands.start.tStart),
        stToWorld(road.referenceLine, marking.sStart, bands.start.tEnd),
        stToWorld(road.referenceLine, marking.sEnd, bands.end.tStart),
        stToWorld(road.referenceLine, marking.sEnd, bands.end.tEnd),
      ]
    })),
  ]
}

function renderRoadSurfacePatch(patch: RoadSurfacePatch, strokeScale: number, surfaceOutlines: boolean, palette: SvgSurfacePalette): string {
  return `<path class="road-surface" data-road-id="${escapeXml(patch.roadId)}"${cutoutAttrs(patch)} d="${surfacePathD(patch)}" fill="${palette.roadSurface}" fill-opacity="1" fill-rule="evenodd" stroke="${palette.roadEdge}" stroke-width="${formatNumber(0.2 * strokeScale)}"${surfaceOutlines ? '' : ' style="stroke:none"'}/>`
}

function renderLaneSurfacePatch(patch: LaneSurfacePatch, palette: SvgSurfacePalette): string {
  return `<path class="lane-surface" data-road-id="${escapeXml(patch.roadId)}" data-section-id="${escapeXml(patch.sectionId)}" data-lane-id="${patch.laneId}" data-lane-type="${escapeXml(patch.laneType)}"${cutoutAttrs(patch)} d="${surfacePathD(patch)}" fill="${palette.laneFill(patch.laneType)}" fill-rule="evenodd"/>`
}

function renderJunctionMovementSurface(surface: JunctionMovementSurface, strokeScale: number, palette: SvgSurfacePalette): string {
  const className = surface.surfaceKind === 'lane-continuation' ? 'junction-continuation' : 'junction-movement'
  return `<polygon class="${className}" data-junction-id="${escapeXml(surface.junctionId)}" data-surface-kind="${surface.surfaceKind}" data-movement-id="${escapeXml(surface.id)}" data-connection-id="${escapeXml(surface.connectionId ?? '')}"${surface.sourceManeuverId ? ` data-source-maneuver-id="${escapeXml(surface.sourceManeuverId)}"` : ''}${surface.sourceLaneContinuationId ? ` data-source-lane-continuation-id="${escapeXml(surface.sourceLaneContinuationId)}"` : ''} data-from-road-id="${escapeXml(surface.from.roadId)}" data-from-lane-id="${surface.from.laneId}" data-to-road-id="${escapeXml(surface.to.roadId)}" data-to-lane-id="${surface.to.laneId}" data-lane-type="${escapeXml(surface.laneType)}" points="${pointsAttr(surface.polygon)}" fill="${palette.laneFill(surface.laneType)}" stroke-width="${formatNumber(0.16 * strokeScale)}"/>`
}

function renderJunctionAssemblySurface(
  assembly: JunctionAssemblySurface,
  strokeScale: number,
  includeDetails: boolean,
  surfaceOutlines: boolean,
  tintLaneSurface: boolean,
  ownedLaneTypes: string[],
  palette: SvgSurfacePalette,
): string {
  const surface = `<path class="junction-assembly" data-junction-id="${escapeXml(assembly.junctionId)}" data-surface-part-count="${assembly.surfaceParts.length}" data-lane-type-surface-count="${assembly.laneTypeSurfaces.length}" data-lane-patch-count="${assembly.lanePatches.length}" data-movement-count="${assembly.movementSurfaces.length}" data-hole-count="${assembly.holes.length}" d="${assemblyPathD(assembly)}" fill-rule="evenodd" stroke-width="${formatNumber(0.22 * strokeScale)}"${surfaceOutlines ? '' : ' style="stroke:none"'}/>`
  const laneTypes = new Set([
    ...assembly.movementSurfaces.map((movement) => movement.laneType),
    ...ownedLaneTypes,
  ])
  const typedLaneTints = tintLaneSurface
    ? assembly.laneTypeSurfaces.map((laneTypeSurface) =>
      `<path class="junction-lane-surface" data-junction-id="${escapeXml(assembly.junctionId)}" data-lane-type="${escapeXml(laneTypeSurface.laneType)}" d="${polygonComponentsPathD(laneTypeSurface.components)}" fill="${palette.laneFill(laneTypeSurface.laneType)}" fill-opacity="${palette.junctionLaneOpacity}" fill-rule="evenodd" style="stroke:none"/>`,
    ).join('')
    : ''
  const fallbackLaneTint = tintLaneSurface && assembly.laneTypeSurfaces.length === 0 && laneTypes.size === 1
    ? `<path class="junction-lane-surface" data-junction-id="${escapeXml(assembly.junctionId)}" data-lane-type="${escapeXml([...laneTypes][0])}" d="${assemblyPathD(assembly)}" fill="${palette.laneFill([...laneTypes][0])}" fill-opacity="${palette.junctionLaneOpacity}" fill-rule="evenodd" style="stroke:none"/>`
    : ''
  if (!includeDetails) return `${surface}${typedLaneTints}${fallbackLaneTint}`
  return [
    surface,
    typedLaneTints,
    fallbackLaneTint,
    ...assembly.surfaceParts.map((part) =>
      `<path class="junction-assembly-part" data-junction-id="${escapeXml(assembly.junctionId)}" data-part-id="${escapeXml(part.id)}" data-part-kind="${escapeXml(part.kind)}" data-lane-type="${escapeXml(part.laneType)}"${part.roadId ? ` data-road-id="${escapeXml(part.roadId)}"` : ''}${part.sectionId ? ` data-section-id="${escapeXml(part.sectionId)}"` : ''}${part.laneId !== undefined ? ` data-lane-id="${part.laneId}"` : ''}${part.surfacePatchId ? ` data-surface-patch-id="${escapeXml(part.surfacePatchId)}"` : ''}${part.movementId ? ` data-movement-id="${escapeXml(part.movementId)}"` : ''} data-hole-count="${part.holes.length}" d="${assemblyPartPathD(part)}" fill="${palette.laneFill(part.laneType)}" fill-rule="evenodd" stroke-width="${formatNumber(0.08 * strokeScale)}"/>`,
    ),
    ...assembly.lanePatches.map((patch) =>
      `<polygon class="junction-lane-patch" data-junction-id="${escapeXml(assembly.junctionId)}" data-road-id="${escapeXml(patch.roadId)}" data-section-id="${escapeXml(patch.sectionId)}" data-lane-id="${patch.laneId}" data-lane-type="${escapeXml(patch.laneType)}"${patch.surfacePatchId ? ` data-surface-patch-id="${escapeXml(patch.surfacePatchId)}"` : ''} points="${pointsAttr(patch.polygon)}" stroke-width="${formatNumber(0.08 * strokeScale)}"/>`,
    ),
  ].join('')
}

function physicalJunctionLaneTypes(topology: RoadPhysicalTopology): Map<string, LaneType[]> {
  const laneTypeByBandId = new Map(topology.corridors.flatMap((corridor) =>
    corridor.sections.flatMap((section) => section.bands.map((band) => [band.id, band.laneType] as const))))
  return new Map(topology.junctions.map((junction) => {
    if (junction.junctionKind === 'crossing') return [junction.junctionId, []]
    const bandIds = [
      ...junction.movements.flatMap((movement) => movement.connectorBandIds),
      ...junction.laneContinuations.flatMap((continuation) => continuation.connectorBandIds),
      ...junction.directLaneLinks.flatMap((link) => [link.from.bandId, link.to.bandId]),
    ]
    return [
      junction.junctionId,
      [...new Set(bandIds
        .map((bandId) => laneTypeByBandId.get(bandId))
        .filter((laneType): laneType is LaneType => laneType !== undefined))],
    ]
  }))
}

function renderJunctionPortal(portal: JunctionPortal, strokeScale: number): string {
  const attrs = `data-junction-id="${escapeXml(portal.junctionId)}" data-road-id="${escapeXml(portal.roadId)}" data-portal-index="${portal.index}" data-lane-ids="${escapeXml(portal.laneIds.join(','))}"`
  return [
    `<path class="portal" ${attrs} d="${pathD(portal.cutLine)}" stroke-width="${formatNumber(0.22 * strokeScale)}"/>`,
    `<circle class="portal-point" ${attrs} cx="${formatNumber(portal.center.x)}" cy="${formatNumber(portal.center.y)}" r="${formatNumber(0.28 * strokeScale)}"/>`,
  ].join('')
}

function surfacePathD(patch: SurfacePatch): string {
  return [patch.outer, ...patch.holes].map((ring) => `${pathD(ring)} Z`).join(' ')
}

function assemblyPathD(assembly: JunctionAssemblySurface): string {
  return polygonComponentsPathD(assembly.components)
}

function polygonComponentsPathD(components: JunctionAssemblySurface['components']): string {
  const rings = components.flatMap((component) => [component.outer, ...component.holes])
  return rings.map((ring) => `${pathD(ring)} Z`).join(' ')
}

function assemblyPartPathD(part: JunctionAssemblySurface['surfaceParts'][number]): string {
  return [part.polygon, ...part.holes.map((hole) => hole.polygon)].map((ring) => `${pathD(ring)} Z`).join(' ')
}

function cutoutAttrs(item: SurfacePatch | ClippedPathSegment): string {
  return item.cutoutJunctionIds.length > 0
    ? ` data-cutout-junction-ids="${escapeXml(item.cutoutJunctionIds.join(','))}"`
    : ''
}

function computeBounds(points: Point2[], padding: number): { minX: number; minY: number; width: number; height: number } {
  if (points.length === 0) return { minX: -padding, minY: -padding, width: padding * 2, height: padding * 2 }
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs) - padding
  const maxX = Math.max(...xs) + padding
  const minY = Math.min(...ys) - padding
  const maxY = Math.max(...ys) + padding
  return { minX, minY, width: maxX - minX, height: maxY - minY }
}

function sampleMarking(road: { referenceLine: RoadNetwork['roads'][number]['referenceLine'] }, startS: number, endS: number, tOffset: number, step: number): Point2[] {
  const count = Math.max(1, Math.ceil((endS - startS) / step))
  const points: Point2[] = []
  for (let i = 0; i <= count; i++) {
    points.push(stToWorld(road.referenceLine, startS + ((endS - startS) * i) / count, tOffset))
  }
  return points
}

interface MarkingBand {
  tStart: number
  tEnd: number
}

function markingBands(marking: RoadMarking): { start: MarkingBand; end: MarkingBand } {
  const tStart = marking.tStart ?? marking.tOffset - (marking.width ?? 0) / 2
  const tEnd = marking.tEnd ?? marking.tOffset + (marking.width ?? 0) / 2
  const start = orderedBand(tStart, tEnd)
  return {
    start,
    end: orderedBand(marking.tStartAtEnd ?? start.tStart, marking.tEndAtEnd ?? start.tEnd),
  }
}

function orderedBand(tStart: number, tEnd: number): MarkingBand {
  return tStart <= tEnd ? { tStart, tEnd } : { tStart: tEnd, tEnd: tStart }
}

function bandAt(marking: RoadMarking, s: number): MarkingBand {
  const bands = markingBands(marking)
  if (marking.sEnd <= marking.sStart + 1e-7) return bands.start
  const ratio = Math.max(0, Math.min(1, (s - marking.sStart) / (marking.sEnd - marking.sStart)))
  return {
    tStart: interpolate(bands.start.tStart, bands.end.tStart, ratio),
    tEnd: interpolate(bands.start.tEnd, bands.end.tEnd, ratio),
  }
}

function interpolate(start: number, end: number, ratio: number): number {
  return start + (end - start) * ratio
}

function renderRoadMarking(road: Road, marking: RoadMarking, step: number, strokeScale: number): string[] {
  const color = markingColor(marking.color)
  const dataAttrs = `data-road-id="${escapeXml(road.id)}" data-marking-id="${escapeXml(marking.id)}" data-marking-kind="${escapeXml(marking.kind)}" data-marking-color="${escapeXml(marking.color ?? 'white')}"`
  const strokeAttrs = `${dataAttrs} style="--marking-color:${color};stroke:${color}"`
  const fillAttrs = `${dataAttrs} style="--marking-color:${color};fill:${color};stroke:none"`
  const lateralLine = (s: number): string => {
    const band = bandAt(marking, s)
    return pathD([stToWorld(road.referenceLine, s, band.tStart), stToWorld(road.referenceLine, s, band.tEnd)])
  }

  if (marking.kind === 'zebra' || marking.kind === 'crosswalk') {
    const parts: string[] = []
    const stripe = 0.5
    for (let s = marking.sStart; s < marking.sEnd - 1e-6; s += stripe * 2) {
      const sEnd = Math.min(s + stripe, marking.sEnd)
      const startBand = bandAt(marking, s)
      const endBand = bandAt(marking, sEnd)
      const polygon = [
        stToWorld(road.referenceLine, s, startBand.tStart),
        stToWorld(road.referenceLine, sEnd, endBand.tStart),
        stToWorld(road.referenceLine, sEnd, endBand.tEnd),
        stToWorld(road.referenceLine, s, startBand.tEnd),
      ]
      parts.push(`<polygon class="marking-fill" ${fillAttrs} points="${pointsAttr(polygon)}"/>`)
    }
    return parts
  }
  if (marking.kind === 'crossing' || marking.kind === 'cycle-crossing') {
    return [marking.sStart, marking.sEnd].map((s) =>
      `<path class="marking" ${strokeAttrs} d="${lateralLine(s)}" stroke-width="${formatNumber((marking.width ?? 0.25) * strokeScale)}" stroke-dasharray="0.5 0.5"/>`,
    )
  }
  if (marking.kind === 'stop-line') {
    return [`<path class="marking" ${strokeAttrs} d="${lateralLine(marking.sStart)}" stroke-width="${formatNumber((marking.width ?? 0.5) * strokeScale)}"/>`]
  }
  if (marking.kind === 'yield-line') {
    return [`<path class="marking" ${strokeAttrs} d="${lateralLine(marking.sStart)}" stroke-width="${formatNumber((marking.width ?? 0.5) * strokeScale)}" stroke-dasharray="0.6 0.3"/>`]
  }
  if (marking.kind === 'hatched-area') {
    const startBand = bandAt(marking, marking.sStart)
    const endBand = bandAt(marking, marking.sEnd)
    const outline = [
      stToWorld(road.referenceLine, marking.sStart, startBand.tStart),
      stToWorld(road.referenceLine, marking.sEnd, endBand.tStart),
      stToWorld(road.referenceLine, marking.sEnd, endBand.tEnd),
      stToWorld(road.referenceLine, marking.sStart, startBand.tEnd),
    ]
    const parts = [`<polygon class="hatched" ${strokeAttrs} points="${pointsAttr(outline)}" stroke-width="${formatNumber(0.15 * strokeScale)}"/>`]
    for (let s = marking.sStart; s + 1.5 <= marking.sEnd + 1e-6; s += 2) {
      const fromBand = bandAt(marking, s)
      const toBand = bandAt(marking, s + 1.5)
      parts.push(`<path class="hatched" ${strokeAttrs} d="${pathD([stToWorld(road.referenceLine, s, fromBand.tStart), stToWorld(road.referenceLine, s + 1.5, toBand.tEnd)])}" stroke-width="${formatNumber(0.12 * strokeScale)}"/>`)
    }
    return parts
  }
  if (marking.kind === 'arrow') {
    return renderArrowMarking(road, marking, strokeScale, strokeAttrs, fillAttrs)
  }
  const points = sampleMarking(road, marking.sStart, marking.sEnd, marking.tOffset, step)
  return [`<path class="marking" ${strokeAttrs} d="${pathD(points)}" stroke-width="${formatNumber((marking.width ?? 0.15) * strokeScale)}"${laneMarkingDash(marking.kind)}/>`]
}

function laneMarkingDash(kind: LaneMarking['kind']): string {
  if (kind === 'guide') return ' stroke-dasharray="0.5 0.5"'
  if (kind === 'broken') return ' stroke-dasharray="3 3"'
  return ''
}

function markingColor(color: LaneMarking['color'] | RoadMarking['color']): string {
  if (color === 'yellow') return '#facc15'
  if (color === 'blue') return '#3b82f6'
  if (color === 'red') return '#ef4444'
  if (color === 'none') return 'transparent'
  return '#fff'
}

interface ArrowShape {
  lines: Array<[[number, number], [number, number]]>
  triangles: Array<Array<[number, number]>>
}

const ARROW_SHAPES: Record<string, ArrowShape> = {
  straight: { lines: [[[0, 0], [3, 0]]], triangles: [[[3, 0.4], [3, -0.4], [4.2, 0]]] },
  left: { lines: [[[0, 0], [2.2, 0]], [[2.2, 0], [2.2, 1]]], triangles: [[[1.8, 1], [2.6, 1], [2.2, 2]]] },
  right: { lines: [[[0, 0], [2.2, 0]], [[2.2, 0], [2.2, -1]]], triangles: [[[1.8, -1], [2.6, -1], [2.2, -2]]] },
  'straight-left': {
    lines: [[[0, 0], [3, 0]], [[1.6, 0], [1.6, 0.9]]],
    triangles: [[[3, 0.4], [3, -0.4], [4.2, 0]], [[1.25, 0.9], [1.95, 0.9], [1.6, 1.8]]],
  },
  'straight-right': {
    lines: [[[0, 0], [3, 0]], [[1.6, 0], [1.6, -0.9]]],
    triangles: [[[3, 0.4], [3, -0.4], [4.2, 0]], [[1.25, -0.9], [1.95, -0.9], [1.6, -1.8]]],
  },
  'left-right': {
    lines: [[[0, 0], [2.2, 0]], [[2.2, 0], [2.2, 0.9]], [[2.2, 0], [2.2, -0.9]]],
    triangles: [[[1.85, 0.9], [2.55, 0.9], [2.2, 1.8]], [[1.85, -0.9], [2.55, -0.9], [2.2, -1.8]]],
  },
  'straight-left-right': {
    lines: [[[0, 0], [3, 0]], [[1.6, 0], [1.6, 0.9]], [[1.6, 0], [1.6, -0.9]]],
    triangles: [
      [[3, 0.4], [3, -0.4], [4.2, 0]],
      [[1.25, 0.9], [1.95, 0.9], [1.6, 1.8]],
      [[1.25, -0.9], [1.95, -0.9], [1.6, -1.8]],
    ],
  },
  'merge-left': { lines: [[[0, 0], [2.8, 0.9]]], triangles: [[[2.45, 1.15], [2.75, 0.4], [3.8, 1.25]]] },
  'merge-right': { lines: [[[0, 0], [2.8, -0.9]]], triangles: [[[2.45, -1.15], [2.75, -0.4], [3.8, -1.25]]] },
}

function renderArrowMarking(
  road: Road,
  marking: RoadMarking,
  strokeScale: number,
  strokeAttrs: string,
  fillAttrs: string,
): string[] {
  const shape = ARROW_SHAPES[marking.arrow ?? 'straight'] ?? ARROW_SHAPES.straight
  const travelSign = marking.direction === 'backward' ? -1 : 1
  const toWorld = (du: number, dn: number): Point2 => stToWorld(
    road.referenceLine,
    marking.sStart + du * travelSign,
    marking.tOffset + dn * travelSign,
  )
  const parts: string[] = []
  for (const [[u0, n0], [u1, n1]] of shape.lines) {
    parts.push(`<path class="marking" ${strokeAttrs} data-arrow="${escapeXml(marking.arrow ?? 'straight')}" d="${pathD([toWorld(u0, n0), toWorld(u1, n1)])}" stroke-width="${formatNumber(0.25 * strokeScale)}"/>`)
  }
  for (const triangle of shape.triangles) {
    parts.push(`<polygon class="marking-fill" ${fillAttrs} data-arrow="${escapeXml(marking.arrow ?? 'straight')}" points="${pointsAttr(triangle.map(([du, dn]) => toWorld(du, dn)))}"/>`)
  }
  return parts
}

function renderRoadObject(road: Road, object: RoadObject, strokeScale: number): string[] {
  if (object.kind === 'parking-space') {
    return parkingStallPolygons(road, object).map((stall, index) =>
      `<polygon class="parking-bay" data-road-id="${escapeXml(road.id)}" data-object-id="${escapeXml(object.id)}" data-orientation="${escapeXml(object.orientation ?? 'parallel')}" data-stall="${index}" points="${pointsAttr(stall)}" stroke-width="${formatNumber(0.12 * strokeScale)}"/>`,
    )
  }
  if (object.kind === 'bollard') {
    const count = object.repeat?.count ?? 1
    const spacing = object.repeat?.spacing ?? 1
    const parts: string[] = []
    for (let i = 0; i < count; i++) {
      const point = stToWorld(
        road.referenceLine,
        object.s + i * spacing,
        object.repeat?.lateralOffsets?.[i] ?? object.t,
      )
      parts.push(`<circle class="bollard" data-road-id="${escapeXml(road.id)}" data-object-id="${escapeXml(object.id)}" data-object-kind="${object.kind}" cx="${formatNumber(point.x)}" cy="${formatNumber(point.y)}" r="${formatNumber(0.25 * strokeScale)}"/>`)
    }
    return parts
  }
  if (object.kind === 'traffic-light' || object.kind === 'traffic-sign') {
    const point = stToWorld(road.referenceLine, object.s, object.t)
    const cssClass = object.kind === 'traffic-light' ? 'traffic-light' : 'traffic-sign'
    return [`<circle class="${cssClass}" data-road-id="${escapeXml(road.id)}" data-object-id="${escapeXml(object.id)}" data-object-kind="${object.kind}" cx="${formatNumber(point.x)}" cy="${formatNumber(point.y)}" r="${formatNumber(0.42 * strokeScale)}" stroke-width="${formatNumber(0.12 * strokeScale)}"/>`]
  }
  if (object.kind === 'guard-rail') {
    const polygons = object.polygon ? [object.polygon] : roadObjectFootprintsWorld(road, object)
    return polygons.map((polygon, index) => `<polygon class="guard-rail" data-road-id="${escapeXml(road.id)}" data-object-id="${escapeXml(object.id)}" data-object-kind="${object.kind}" data-instance="${index}" points="${pointsAttr(polygon)}" stroke-width="${formatNumber(0.1 * strokeScale)}"/>`)
  }
  if (object.kind === 'driveway') {
    const polygons = object.polygon ? [object.polygon] : roadObjectFootprintsWorld(road, object)
    return polygons.map((polygon, index) => `<polygon class="driveway" data-road-id="${escapeXml(road.id)}" data-object-id="${escapeXml(object.id)}" data-object-kind="${object.kind}" data-instance="${index}" points="${pointsAttr(polygon)}" fill="#d6b98c" fill-opacity=".72" stroke="#8a6a3e" stroke-width="${formatNumber(0.12 * strokeScale)}"/>`)
  }
  if (object.kind === 'planter') {
    const polygons = object.polygon ? [object.polygon] : roadObjectFootprintsWorld(road, object)
    return polygons.map((polygon, index) => `<polygon class="planter" data-road-id="${escapeXml(road.id)}" data-object-id="${escapeXml(object.id)}" data-object-kind="${object.kind}" data-instance="${index}" points="${pointsAttr(polygon)}" fill="#86a873" fill-opacity=".82" stroke="#36543a" stroke-width="${formatNumber(0.12 * strokeScale)}"/>`)
  }
  if (object.kind === 'custom') {
    const polygons = object.polygon ? [object.polygon] : roadObjectFootprintsWorld(road, object)
    return polygons.map((polygon, index) => `<polygon class="custom-object" data-road-id="${escapeXml(road.id)}" data-object-id="${escapeXml(object.id)}" data-object-kind="${object.kind}" data-instance="${index}" points="${pointsAttr(polygon)}" stroke-width="${formatNumber(0.16 * strokeScale)}"/>`)
  }
  return []
}

export function parkingStallPolygons(road: Road, object: RoadObject): Point2[][] {
  return roadObjectFootprintsWorld(road, object)
}

function objectFootprint(road: Road, object: RoadObject): Point2[] | undefined {
  return roadObjectFootprintsWorld(road, object)[0]
}

function cutoutSurfacesForRoad(road: Road, junctionSurfaces: JunctionSurface[]): JunctionSurface[] {
  if (road.kind === 'connector' && road.junctionId) return []
  return junctionSurfacesForRoad(junctionSurfaces, road.id)
}

function roadPathCutouts(
  road: Road,
  junctionSurfaces: JunctionSurface[],
  gradeSeparationDecks: GradeSeparationDeckEvidence[],
): JunctionSurface[] {
  const deckCutouts = gradeSeparationDecks
    .filter((evidence) => evidence.gradeSeparations.some((relation) => relation.lowerRoad.roadId === road.id))
    .map((evidence): JunctionSurface => ({
      junctionId: evidence.gradeSeparations.map((relation) => relation.id).join(','),
      roadIds: [road.id],
      patches: [],
      components: [],
      polygon: evidence.polygon,
    }))
  return [...cutoutSurfacesForRoad(road, junctionSurfaces), ...deckCutouts]
}

function pathD(points: Point2[]): string {
  if (points.length === 0) return ''
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${formatNumber(point.x)} ${formatNumber(point.y)}`).join(' ')
}

function pointsAttr(points: Point2[]): string {
  return points.map((point) => `${formatNumber(point.x)},${formatNumber(point.y)}`).join(' ')
}

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}
