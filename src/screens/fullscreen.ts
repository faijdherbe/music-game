import {h} from './dom.ts'

type Vendor = {webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void}

const SVG = 'http://www.w3.org/2000/svg'
const ENTER = 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'
const EXIT = 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5'

/** Small button in the corner of every screen. Returns null where the browser cannot go full screen. */
export const fullscreenButton = (): HTMLButtonElement | null => {
  const root = document.documentElement as HTMLElement & {webkitRequestFullscreen?: () => void}
  const page = document as Document & Vendor
  const enter = root.requestFullscreen ?? root.webkitRequestFullscreen
  const exit = page.exitFullscreen ?? page.webkitExitFullscreen
  if (!enter || !exit || document.fullscreenEnabled === false) return null

  const isActive = (): boolean => Boolean(page.fullscreenElement ?? page.webkitFullscreenElement)
  const icon = document.createElementNS(SVG, 'svg')
  icon.setAttribute('viewBox', '0 0 24 24')
  icon.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(SVG, 'path')
  icon.append(path)

  const toggle = async (): Promise<void> => {
    try {
      await (isActive() ? exit.call(page) : enter.call(root))
    } catch {
      // The browser refused. Everything keeps working in the normal window.
    }
  }
  const button = h('button', {class: 'fullscreen-button', type: 'button', on: {click: () => void toggle()}})
  button.append(icon)
  const render = (): void => {
    path.setAttribute('d', isActive() ? EXIT : ENTER)
    button.setAttribute('aria-label', isActive() ? 'Leave full screen' : 'Full screen')
  }
  document.addEventListener('fullscreenchange', render)
  document.addEventListener('webkitfullscreenchange', render)
  render()
  return button
}
