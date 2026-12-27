import {expect, type Browser, type BrowserContextOptions, type Page} from '@playwright/test'

export const OUTCOMES = ['Title', 'Artist', 'Solo or group', 'Sing']
export const PHONE: BrowserContextOptions = {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 2}
export const TABLET: BrowserContextOptions = {viewport: {width: 1180, height: 820}, hasTouch: true}

/** Opens a separate browser profile, like another device. */
export const openDevice = async (browser: Browser, options: BrowserContextOptions = PHONE): Promise<Page> => {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  page.on('pageerror', error => {
    throw error
  })
  return page
}

export const createGame = async (page: Page, name: string, outcomes: string[]): Promise<void> => {
  await page.goto('/')
  await page.getByRole('button', {name: 'New game'}).click()
  await page.getByLabel('Name of the game').fill(name)
  for (const [index, label] of outcomes.entries()) {
    if (index > 0) await page.getByRole('button', {name: 'Add outcome'}).click()
    await page.getByLabel(`Outcome ${index + 1}`, {exact: true}).fill(label)
  }
  await page.getByRole('button', {name: 'Save and open the room'}).click()
}

export const roomLink = async (host: Page): Promise<string> => {
  const setup = host.locator('.setup')
  await expect(setup).toBeVisible()
  return (await setup.getAttribute('data-link'))!
}

export const join = async (page: Page, link: string, name: string): Promise<void> => {
  await page.goto(link)
  await page.getByLabel('What is your name?').fill(name)
  await page.getByRole('button', {name: 'Join', exact: true}).click()
  await expect(stage(page)).toBeVisible({timeout: 30_000})
}

export const stage = (page: Page) => page.locator('.stage')
export const waitForPhase = (page: Page, phase: string) => expect(stage(page)).toHaveAttribute('data-phase', phase)
export const waitForMode = (page: Page, mode: string) => expect(stage(page)).toHaveAttribute('data-mode', mode)
export const buzz = (page: Page) => page.getByRole('button', {name: 'Buzzer'}).click({position: {x: 180, y: 420}})

export const hold = (page: Page) => page.getByRole('button', {name: 'Buzzer'}).click({position: {x: 180, y: 420}, delay: 900})
