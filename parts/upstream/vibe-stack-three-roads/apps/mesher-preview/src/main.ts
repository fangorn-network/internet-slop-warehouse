import { canonicalRoadCommandScripts } from '@three-roads/core'
import { createCaseNavigator } from './case-navigation.ts'
import { RoadPreviewViewer } from './road-preview-viewer.ts'
import { bindViewerUi } from './viewer-ui.ts'
import './preview.css'

declare global {
  interface Window { roadPreviewReady?: boolean; roadPreviewError?: string }
}

const viewer = new RoadPreviewViewer(requiredElement<HTMLCanvasElement>('preview'))
const navigator = createCaseNavigator(canonicalRoadCommandScripts)
const ui = bindViewerUi({ navigator, viewer })

navigator.subscribe(async (selection) => {
  window.roadPreviewReady = false
  window.roadPreviewError = undefined
  document.body.dataset.ready = 'false'
  ui.showLoading(selection)

  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  try {
    await viewer.load(selection.script)
    ui.showReady(selection)
    window.roadPreviewReady = true
    document.body.dataset.ready = 'true'
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    ui.showError(message)
    window.roadPreviewError = message
  }
})

navigator.selectFromUrl()

function requiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!element) throw new Error(`Missing #${id}`)
  return element as T
}
