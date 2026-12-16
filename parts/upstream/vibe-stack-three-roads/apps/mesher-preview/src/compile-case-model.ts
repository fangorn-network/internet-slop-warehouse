import { replayRoadCommandScript, type CanonicalRoadCommandScript } from '@three-roads/core'
import {
  buildRoadInfrastructureModel,
  buildRoadSurfaceModel,
  meshRoadSurfaceModel,
} from '@three-roads/mesher'
import { Group } from 'three'
import { infrastructureMeshGroup } from './infrastructure-mesh.ts'
import { roadMeshGroup } from './road-mesh.ts'

export function compileCaseModel(script: CanonicalRoadCommandScript) {
  const replay = replayRoadCommandScript(script)
  if (!replay.compilation.network || !replay.compilation.physicalTopology) {
    throw new Error(`Case ${script.id} did not produce compiled topology`)
  }
  const surface = buildRoadSurfaceModel(replay.compilation.network, replay.compilation.physicalTopology, {
    maxSegmentLength: 2.5,
    maxChordError: 0.03,
    maxProfileError: 0.015,
  })
  const infrastructure = buildRoadInfrastructureModel(
    replay.compilation.network,
    replay.compilation.physicalTopology,
  )
  const group = new Group()
  group.add(
    roadMeshGroup(meshRoadSurfaceModel(surface)),
    infrastructureMeshGroup(infrastructure),
  )
  return group
}
