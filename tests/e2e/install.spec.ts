import {expect, test, type Page} from '@playwright/test'
import {createGame, openDevice} from './helpers.ts'

const waitForWorker = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller !== null)

test('starts without a connection after the first visit', async ({browser}) => {
  const page = await openDevice(browser)
  await createGame(page, 'Quiz night', ['Title', 'Artist'])
  await page.goto('/')
  await waitForWorker(page)
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByText('Quiz night')).toBeVisible()
  expect(await page.evaluate(async () => (await document.fonts.load("900 40px 'Big Shoulders Display'")).length)).toBeGreaterThan(0)
})

test('meets the install requirements of the browser', async ({browser}) => {
  const page = await openDevice(browser)
  await page.goto('/')
  await waitForWorker(page)
  const session = await page.context().newCDPSession(page)
  const {errors} = await session.send('Page.getAppManifest')
  expect(errors).toEqual([])
  const {installabilityErrors} = await session.send('Page.getInstallabilityErrors')
  // Test profiles count as private windows, where installing is never possible.
  expect(installabilityErrors.filter(error => error.errorId !== 'in-incognito')).toEqual([])
})

test('removes stored files of older versions only', async ({browser}) => {
  const page = await openDevice(browser)
  // A plain file, so the app does not start its service worker yet.
  await page.goto('/manifest.webmanifest')
  await page.evaluate(async () => {
    await caches.open('buzzer-old')
    await caches.open('another-app')
  })
  await page.goto('/')
  await waitForWorker(page)
  const names = await page.evaluate(() => caches.keys())
  expect(names).not.toContain('buzzer-old')
  expect(names).toContain('another-app')
  expect(names.filter(name => name.startsWith('buzzer-'))).toHaveLength(1)
})

test('offers a button when the browser can install the app', async ({browser}) => {
  const page = await openDevice(browser)
  await page.goto('/')
  const button = page.getByRole('button', {name: 'Install app'})
  await expect(button).toBeHidden()
  await page.evaluate(() => window.dispatchEvent(Object.assign(new Event('beforeinstallprompt', {cancelable: true}), {prompt: async () => {}})))
  await expect(button).toBeVisible()
  await button.click()
  await expect(button).toBeHidden()
})
