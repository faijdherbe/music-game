// @vitest-environment jsdom
import {describe, expect, it, vi} from 'vitest'
import {Installer, isInstalled} from '../../src/pwa/install.ts'
import {registerWorker} from '../../src/pwa/register.ts'
import {installOffer} from '../../src/screens/install.ts'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'

const fakePage = ({userAgent = 'Android', maxTouchPoints = 0, standalone = false, mode = 'browser', fullscreenElement = null as Element | null} = {}): Window =>
  Object.assign(new EventTarget(), {
    navigator: {userAgent, maxTouchPoints, standalone},
    document: {fullscreenElement},
    matchMedia: (query: string) => ({matches: query === `(display-mode: ${mode})`})
  }) as unknown as Window

const offerInstall = (page: Window) => {
  const event = Object.assign(new Event('beforeinstallprompt', {cancelable: true}), {prompt: vi.fn(async () => {})})
  page.dispatchEvent(event)
  return event
}

describe('isInstalled', () => {
  it('recognizes an app on the home screen', () => {
    expect(isInstalled(fakePage())).toBe(false)
    expect(isInstalled(fakePage({standalone: true}))).toBe(true)
    expect(isInstalled(fakePage({mode: 'standalone'}))).toBe(true)
    expect(isInstalled(fakePage({mode: 'fullscreen'}))).toBe(true)
  })

  it('does not mistake a full screen tab for an installed app', () => {
    expect(isInstalled(fakePage({mode: 'fullscreen', fullscreenElement: document.body}))).toBe(false)
  })
})

describe('Installer', () => {
  it('opens the install dialog once per event', async () => {
    const page = fakePage()
    const installer = new Installer(page)
    expect(installer.option).toBe('none')
    const event = offerInstall(page)
    expect(event.defaultPrevented).toBe(true)
    expect(installer.option).toBe('prompt')
    await installer.install()
    await installer.install()
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(installer.option).toBe('none')
  })

  it('stops offering after an install from the browser menu', () => {
    const page = fakePage()
    const installer = new Installer(page)
    offerInstall(page)
    page.dispatchEvent(new Event('appinstalled'))
    expect(installer.option).toBe('none')
  })

  it.each([
    ['an iPhone', {userAgent: IPHONE}, 'ios'],
    ['an iPad', {userAgent: MAC, maxTouchPoints: 5}, 'ios'],
    ['a Mac', {userAgent: MAC}, 'none'],
    ['an iPhone with the app installed', {userAgent: IPHONE, standalone: true}, 'none']
  ])('knows what to offer on %s', (_, options, expected) => {
    expect(new Installer(fakePage(options)).option).toBe(expected)
  })
})

describe('installOffer', () => {
  it('shows the button only while the app can be installed', () => {
    const page = fakePage()
    const {element, destroy} = installOffer(new Installer(page))
    expect(element.hidden).toBe(true)
    const event = offerInstall(page)
    expect(element.hidden).toBe(false)
    expect(element.querySelector('p')!.hidden).toBe(true)
    element.querySelector('button')!.click()
    expect(event.prompt).toHaveBeenCalled()
    expect(element.hidden).toBe(true)
    destroy()
    offerInstall(page)
    expect(element.hidden).toBe(true)
  })

  it('explains the steps on an iPhone', () => {
    const {element} = installOffer(new Installer(fakePage({userAgent: IPHONE})))
    expect(element.hidden).toBe(false)
    expect(element.querySelector('button')!.hidden).toBe(true)
    expect(element.querySelector('p')!.hidden).toBe(false)
  })
})

describe('registerWorker', () => {
  it('survives a browser that refuses or does not know service workers', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const register = vi.fn().mockRejectedValue(new Error('refused'))
    await registerWorker({register} as unknown as ServiceWorkerContainer)
    expect(warn).toHaveBeenCalledTimes(1)
    await registerWorker(undefined)
    expect(register).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})
