import type { CanonicalRoadCommandScript } from '@three-roads/core'
import {
  ACESFilmicToneMapping,
  Box3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { fitPreviewCamera } from './camera.ts'
import { compileCaseModel } from './compile-case-model.ts'
import { disposeObject } from './dispose-object.ts'
import { FlyCameraController } from './fly-camera-controller.ts'

export type CameraMode = 'orbit' | 'fly'

export class RoadPreviewViewer {
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(38)
  private readonly renderer: WebGLRenderer
  private readonly controls: OrbitControls
  private readonly flyControls: FlyCameraController
  private readonly sun = new DirectionalLight(0xfff4dd, 4.2)
  private modelRoot?: Group
  private bounds?: Box3
  private loadGeneration = 0
  private cameraMode: CameraMode = 'orbit'
  private sceneScale = 100

  constructor(canvas: HTMLCanvasElement) {
    this.scene.background = new Color(0x9fa8ad)
    this.scene.add(new HemisphereLight(0xdfeaf1, 0x485043, 2.2), this.sun)
    this.sun.castShadow = true

    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.screenSpacePanning = false
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.flyControls = new FlyCameraController(this.camera, canvas)

    this.resize()
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.renderer.setAnimationLoop(() => {
      if (this.cameraMode === 'orbit') this.controls.update()
      else this.flyControls.update(this.sceneScale)
      this.renderer.render(this.scene, this.camera)
    })
  }

  async load(script: CanonicalRoadCommandScript): Promise<void> {
    const generation = ++this.loadGeneration
    const road = compileCaseModel(script)
    if (generation !== this.loadGeneration) {
      disposeObject(road)
      return
    }

    this.removeCurrentModel()
    const bounds = new Box3().setFromObject(road)
    const center = bounds.getCenter(new Vector3())
    const size = bounds.getSize(new Vector3())
    this.sceneScale = Math.max(size.x, size.y, size.z, 1)
    const groundSize = Math.max(size.x, size.z, 1) * 4
    const ground = new Mesh(
      new PlaneGeometry(groundSize, groundSize),
      new MeshStandardMaterial({ color: 0x4d5c4b, roughness: 1 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.set(center.x, bounds.min.y - 0.22, center.z)
    ground.receiveShadow = true

    const root = new Group()
    root.add(road, ground)
    this.scene.add(root)
    this.modelRoot = root
    this.bounds = bounds
    this.sun.position.set(center.x - size.x, center.y + Math.max(size.x, size.z), center.z - size.z * 0.6)
    this.resetCamera()
  }

  resetCamera(): void {
    if (!this.bounds) return
    fitPreviewCamera(this.camera, this.bounds, this.aspect())
    this.controls.target.copy(this.bounds.getCenter(new Vector3()))
    this.controls.update()
    this.controls.saveState()
  }

  setCameraMode(mode: CameraMode): void {
    if (mode === this.cameraMode) return
    this.cameraMode = mode
    const orbitDistance = Math.max(this.controls.target.distanceTo(this.camera.position), 20)
    this.controls.enabled = mode === 'orbit'
    this.flyControls.setEnabled(mode === 'fly')
    if (mode === 'orbit') {
      this.controls.target.copy(this.flyControls.viewTarget(orbitDistance))
      this.controls.update()
    }
  }

  private resize(): void {
    const canvas = this.renderer.domElement
    const width = Math.max(canvas.clientWidth, 1)
    const height = Math.max(canvas.clientHeight, 1)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  private aspect(): number {
    const canvas = this.renderer.domElement
    return Math.max(canvas.clientWidth, 1) / Math.max(canvas.clientHeight, 1)
  }

  private removeCurrentModel(): void {
    if (!this.modelRoot) return
    this.scene.remove(this.modelRoot)
    disposeObject(this.modelRoot)
    this.modelRoot = undefined
  }
}
