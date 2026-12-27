import {expect, test, type Page} from '@playwright/test'
import {createGame, PHONE, roomLink, TABLET} from './helpers.ts'

/** Nothing may stick out sideways, on any screen size. */
const expectFits = async (page: Page): Promise<void> => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

for (const [device, options] of [['phone', PHONE], ['tablet', TABLET], ['upright tablet', {...TABLET, viewport: {width: 820, height: 1180}}]] as const) {
  test.describe(device, () => {
    test.use(options)

    test('creates, edits and deletes a game', async ({page}) => {
      await page.goto('/')
      await expect(page.getByText('You have no games yet')).toBeVisible()
      await expectFits(page)
      await page.getByRole('button', {name: 'New game'}).click()
      await page.getByRole('button', {name: 'Save and open the room'}).click()
      await expect(page.getByRole('alert')).toHaveText('Give the game a name.')

      await createGame(page, 'Music quiz', ['Title', 'Artist'])
      await roomLink(page)
      await expectFits(page)
      await expect(page.getByText('they will simply take turns')).toBeVisible()
      await page.getByLabel(/Never the same outcome/).uncheck()
      await expect(page.getByText('they will simply take turns')).toBeHidden()

      await page.getByRole('button', {name: 'Edit'}).click()
      await expect(page.getByLabel('Outcome 2', {exact: true})).toHaveValue('Artist')
      await page.getByRole('button', {name: 'Color and animation of outcome 2'}).click()
      await expectFits(page)
      await page.getByRole('button', {name: 'Purple'}).click()
      await page.getByRole('button', {name: 'Kaleido'}).click()
      await expect(page.getByRole('button', {name: 'Kaleido'})).toHaveAttribute('aria-pressed', 'true')
      if (device === 'phone') await page.getByRole('button', {name: 'Done'}).click()
      await page.getByRole('button', {name: 'Save and open the room'}).click()
      await roomLink(page)

      await page.reload()
      await page.getByRole('button', {name: 'Edit'}).click()
      await page.getByRole('button', {name: 'Color and animation of outcome 2'}).click()
      await expect(page.getByRole('button', {name: 'Purple'})).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByRole('button', {name: 'Kaleido'})).toHaveAttribute('aria-pressed', 'true')
      if (device === 'phone') await page.getByRole('button', {name: 'Done'}).click()

      await page.getByRole('button', {name: 'Cancel'}).click()
      page.on('dialog', dialog => dialog.accept())
      await page.getByRole('button', {name: 'Delete Music quiz'}).click()
      await expect(page.getByText('You have no games yet')).toBeVisible()
    })
  })
}

test('refuses a broken room link', async ({page}) => {
  await page.goto('/#join=nonsense')
  await expect(page.getByRole('heading', {name: 'My games'})).toBeVisible()
})
