/** How long to hold the screen before the settings open. */
export const HOLD_MS = 600
const MOVE_TOLERANCE_PX = 12

type Handlers = {
  /** Whether a touch counts at once. During an open round every millisecond matters. */
  isInstant: () => boolean
  onTap: (event: PointerEvent) => void
  onHold: () => void
}

/** Tells a tap from a long press. Returns a function that stops listening. */
export const listenForPress = (element: HTMLElement, {isInstant, onTap, onHold}: Handlers): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  let start: PointerEvent | null = null

  const cancel = (): void => {
    clearTimeout(timer)
    start = null
  }
  const down = (event: PointerEvent): void => {
    cancel()
    if (event.button !== 0 || !event.isPrimary) return
    if (isInstant()) {
      onTap(event)
      return
    }
    start = event
    timer = setTimeout(() => {
      cancel()
      onHold()
    }, HOLD_MS)
  }
  const move = (event: PointerEvent): void => {
    if (start && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > MOVE_TOLERANCE_PX) cancel()
  }
  const up = (event: PointerEvent): void => {
    if (start) onTap(event)
    cancel()
  }

  element.addEventListener('pointerdown', down)
  element.addEventListener('pointermove', move)
  element.addEventListener('pointerup', up)
  element.addEventListener('pointercancel', cancel)
  element.addEventListener('pointerleave', cancel)
  return () => {
    cancel()
    element.removeEventListener('pointerdown', down)
    element.removeEventListener('pointermove', move)
    element.removeEventListener('pointerup', up)
    element.removeEventListener('pointercancel', cancel)
    element.removeEventListener('pointerleave', cancel)
  }
}
