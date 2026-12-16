import type { CaseSelection } from './case-navigation.ts'
import type { CaseNavigator } from './case-navigation.ts'
import type { RoadPreviewViewer } from './road-preview-viewer.ts'
import type { CameraMode } from './road-preview-viewer.ts'

interface ViewerUiOptions { navigator: CaseNavigator; viewer: RoadPreviewViewer }

export interface ViewerUi {
  showError(message: string): void
  showLoading(selection: CaseSelection): void
  showReady(selection: CaseSelection): void
}

export function bindViewerUi({ navigator, viewer }: ViewerUiOptions): ViewerUi {
  const select = element<HTMLSelectElement>('case-select')
  const counter = element<HTMLOutputElement>('case-counter')
  const loading = element<HTMLDivElement>('loading-state')
  const error = element<HTMLDivElement>('error-state')
  const previous = element<HTMLButtonElement>('previous-case')
  const next = element<HTMLButtonElement>('next-case')
  const cameraModeButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-camera-mode]')]

  for (const [index, script] of navigator.cases.entries()) {
    const option = document.createElement('option')
    option.value = String(index)
    option.textContent = script.name
    select.append(option)
  }

  previous.addEventListener('click', navigator.previous)
  next.addEventListener('click', navigator.next)
  select.addEventListener('change', () => navigator.select(Number(select.value)))
  element<HTMLButtonElement>('reset-camera').addEventListener('click', () => viewer.resetCamera())
  for (const button of cameraModeButtons) {
    button.addEventListener('click', () => {
      const mode = button.dataset.cameraMode as CameraMode
      viewer.setCameraMode(mode)
      for (const candidate of cameraModeButtons) {
        const active = candidate === button
        candidate.classList.toggle('is-active', active)
        candidate.setAttribute('aria-pressed', String(active))
      }
    })
  }
  addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return
    if (event.key === 'ArrowLeft') { event.preventDefault(); navigator.previous() }
    if (event.key === 'ArrowRight') { event.preventDefault(); navigator.next() }
  })

  const update = (selection: CaseSelection): void => {
    select.value = String(selection.index)
    counter.value = `${selection.index + 1} / ${selection.total}`
  }

  return {
    showLoading: (selection) => {
      update(selection)
      loading.hidden = false
      error.hidden = true
      previous.disabled = true
      next.disabled = true
      select.disabled = true
    },
    showReady: (selection) => {
      update(selection)
      loading.hidden = true
      previous.disabled = false
      next.disabled = false
      select.disabled = false
    },
    showError: (message) => {
      loading.hidden = true
      error.textContent = message
      error.hidden = false
      previous.disabled = false
      next.disabled = false
      select.disabled = false
    },
  }
}

function element<T extends HTMLElement>(id: string): T {
  const value = document.getElementById(id)
  if (!value) throw new Error(`Missing #${id}`)
  return value as T
}
