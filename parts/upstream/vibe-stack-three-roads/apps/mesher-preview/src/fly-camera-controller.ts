import { Euler, MathUtils, PerspectiveCamera, Vector3 } from 'three'

const FLY_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
])

export class FlyCameraController {
  private readonly look = new Euler(0, 0, 0, 'YXZ')
  private readonly pressed = new Set<string>()
  private readonly velocity = new Vector3()
  private enabled = false
  private dragging = false
  private previousFrameTime = performance.now()

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
  ) {
    canvas.addEventListener('mousedown', (event) => this.startLooking(event))
    addEventListener('mouseup', () => { this.dragging = false })
    addEventListener('mousemove', (event) => this.updateLook(event))
    addEventListener('keydown', (event) => this.setKey(event, true))
    addEventListener('keyup', (event) => this.setKey(event, false))
    addEventListener('blur', () => this.pressed.clear())
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    this.pressed.clear()
    this.velocity.set(0, 0, 0)
    this.dragging = false
    this.previousFrameTime = performance.now()
    if (enabled) this.look.setFromQuaternion(this.camera.quaternion)
    else if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  update(sceneScale: number): void {
    const now = performance.now()
    const delta = Math.min((now - this.previousFrameTime) / 1000, 0.05)
    this.previousFrameTime = now
    if (!this.enabled) return
    const baseSpeed = MathUtils.clamp(sceneScale * 0.01, 3, 18)
    const boosted = this.pressed.has('ShiftLeft') || this.pressed.has('ShiftRight')
    const targetSpeed = baseSpeed * (boosted ? 4 : 1)
    const forward = this.camera.getWorldDirection(new Vector3()).normalize()
    const right = new Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize()
    const targetVelocity = new Vector3()
    if (this.pressed.has('KeyW')) targetVelocity.add(forward)
    if (this.pressed.has('KeyS')) targetVelocity.sub(forward)
    if (this.pressed.has('KeyA')) targetVelocity.sub(right)
    if (this.pressed.has('KeyD')) targetVelocity.add(right)
    if (this.pressed.has('Space')) targetVelocity.y += 1
    if (this.pressed.has('ControlLeft') || this.pressed.has('ControlRight')) targetVelocity.y -= 1
    if (targetVelocity.lengthSq() > 0) targetVelocity.normalize().multiplyScalar(targetSpeed)
    this.velocity.lerp(targetVelocity, 1 - Math.exp(-7 * delta))
    this.camera.position.addScaledVector(this.velocity, delta)
  }

  private startLooking(event: MouseEvent): void {
    if (!this.enabled || event.button !== 0) return
    this.dragging = true
    const request = this.canvas.requestPointerLock?.()
    request?.catch(() => undefined)
  }

  private updateLook(event: MouseEvent): void {
    if (!this.enabled || (!this.dragging && document.pointerLockElement !== this.canvas)) return
    this.look.y -= event.movementX * 0.002
    this.look.x = MathUtils.clamp(this.look.x - event.movementY * 0.002, -Math.PI * 0.495, Math.PI * 0.495)
    this.camera.quaternion.setFromEuler(this.look)
  }

  viewTarget(distance: number): Vector3 {
    return this.camera.position.clone().add(this.camera.getWorldDirection(new Vector3()).multiplyScalar(distance))
  }

  private setKey(event: KeyboardEvent, pressed: boolean): void {
    if (!this.enabled || !FLY_KEYS.has(event.code)) return
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
    event.preventDefault()
    if (pressed) this.pressed.add(event.code)
    else this.pressed.delete(event.code)
  }
}
