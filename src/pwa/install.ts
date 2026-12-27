/** Chromium browsers send this event when the app can be installed. It is not in the DOM types. */
type InstallEvent = Event & {prompt: () => Promise<unknown>}

/** prompt: we can open the install dialog. ios: only the share menu can do it. none: nothing to offer. */
export type InstallOption = 'prompt' | 'ios' | 'none'

const isIos = ({userAgent, maxTouchPoints}: Navigator): boolean =>
  // An iPad presents itself as a Mac, but a Mac has no touch screen.
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)

/** Whether the app runs from the home screen, and not in a browser tab. */
export const isInstalled = (page: Window = window): boolean => {
  const mode = (name: string): boolean => page.matchMedia?.(`(display-mode: ${name})`).matches ?? false
  if ((page.navigator as Navigator & {standalone?: boolean}).standalone === true || mode('standalone')) return true
  // A tab in full screen also reports this mode.
  return mode('fullscreen') && !page.document.fullscreenElement
}

/** Keeps track of whether and how this device can install the app. */
export class Installer {
  private event: InstallEvent | null = null
  private readonly listeners = new Set<() => void>()

  constructor(private readonly page: Window = window) {
    page.addEventListener('beforeinstallprompt', event => {
      // Keep the event, so our own button can open the dialog later.
      event.preventDefault()
      this.update(event as InstallEvent)
    })
    page.addEventListener('appinstalled', () => this.update(null))
  }

  get option(): InstallOption {
    if (isInstalled(this.page)) return 'none'
    if (this.event) return 'prompt'
    return isIos(this.page.navigator) ? 'ios' : 'none'
  }

  async install(): Promise<void> {
    const event = this.event
    if (!event) return
    // The browser accepts every event only once, and sends a new one if needed.
    this.update(null)
    await event.prompt()
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  private update(event: InstallEvent | null): void {
    this.event = event
    for (const listener of this.listeners) listener()
  }
}
