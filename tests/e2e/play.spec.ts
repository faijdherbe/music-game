import {expect, test} from '@playwright/test'
import {buzz, createGame, hold, join, openDevice, OUTCOMES, PHONE, roomLink, stage, TABLET, waitForMode, waitForPhase} from './helpers.ts'

test('plays rounds with four outcomes on a host tablet and two phones', async ({browser}) => {
  const host = await openDevice(browser, TABLET)
  await createGame(host, 'Music quiz', OUTCOMES)
  const link = await roomLink(host)
  const [sam, noor] = [await openDevice(browser), await openDevice(browser)]
  await join(sam, link, 'Sam')
  await join(noor, link, 'Noor')
  await expect(host.getByText('2 players in the room')).toBeVisible()
  await waitForPhase(sam, 'lobby')

  await host.getByRole('button', {name: /Host view/}).click()
  await expect(host.locator('svg.qr')).toBeHidden()

  let previous = ''
  for (const [winner, loser, name] of [[sam, noor, 'Sam'], [noor, sam, 'Noor'], [sam, noor, 'Sam']] as const) {
    for (const page of [host, sam, noor]) await waitForPhase(page, 'ready')
    await buzz(winner)
    for (const page of [host, winner]) await waitForMode(page, 'reveal')
    await waitForMode(loser, 'dimmed')
    await expect(host.locator('.winner')).toHaveText(name)
    for (const page of [host, winner]) await waitForMode(page, 'result')

    const outcome = (await stage(host).getAttribute('data-outcome'))!
    expect(OUTCOMES).toContain(outcome)
    expect(outcome).not.toBe(previous)
    previous = outcome
    await expect(stage(winner)).toHaveAttribute('data-outcome', outcome)
    await expect(stage(loser)).toHaveAttribute('data-outcome', '')

    await host.waitForTimeout(600)
    await buzz(host)
  }
  for (const page of [host, sam, noor]) await waitForMode(page, 'idle')
})

test('a classic game shows the result right away, and the host can play along', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Classic', ['First!'])
  const sam = await openDevice(browser)
  await join(sam, await roomLink(host), 'Sam')
  await host.getByRole('button', {name: /Join here/}).click()
  await host.getByLabel('What is your name?').fill('Jo')
  await host.getByRole('button', {name: 'Start'}).click()

  for (const page of [host, sam]) await waitForPhase(page, 'ready')
  await buzz(host)
  await waitForMode(host, 'result')
  await expect(stage(host)).toHaveAttribute('data-outcome', 'First!')
  await waitForMode(sam, 'dimmed')

  // A stray tap does not skip the result. Only the button opens the next round.
  await host.waitForTimeout(600)
  await buzz(host)
  await waitForMode(host, 'result')
  await host.getByRole('button', {name: 'Next round'}).click()

  await waitForPhase(sam, 'ready')
  await buzz(sam)
  await waitForMode(sam, 'result')
  await waitForMode(host, 'dimmed')
  await expect(host.getByRole('button', {name: 'Next round'})).toBeVisible()
})

test('someone can join during the game, and the QR code closes when a player taps', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Late', ['A', 'B', 'C'])
  const link = await roomLink(host)
  const sam = await openDevice(browser)
  await join(sam, link, 'Sam')
  await host.getByRole('button', {name: /Host view/}).click()
  await waitForPhase(sam, 'ready')

  await host.getByRole('button', {name: 'Show QR code'}).click()
  await expect(host.getByRole('dialog', {name: 'Join the game'})).toBeVisible()
  const late = await openDevice(browser)
  await join(late, link, 'Late')
  await waitForPhase(late, 'ready')

  await buzz(late)
  await expect(host.getByRole('dialog', {name: 'Join the game'})).toBeHidden()
  await expect(host.locator('.winner')).toHaveText('Late')
})

test('a player who leaves does not block the round, and a reload brings a player back', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Leave', ['A', 'B'])
  const link = await roomLink(host)
  const [sam, noor] = [await openDevice(browser), await openDevice(browser)]
  await join(sam, link, 'Sam')
  await join(noor, link, 'Noor')
  await expect(host.getByText('2 players in the room')).toBeVisible()
  await noor.context().close()
  await expect(host.getByText('1 player in the room')).toBeVisible()

  await host.getByRole('button', {name: /Host view/}).click()
  await waitForPhase(sam, 'ready')
  await sam.reload()
  await waitForPhase(sam, 'ready')
  await buzz(sam)
  await waitForMode(sam, 'result')
  await expect(host.locator('.winner')).toHaveText('Sam')
})

test('the host returns to the same room after a reload', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Reload', ['A'])
  const link = await roomLink(host)
  const sam = await openDevice(browser)
  await join(sam, link, 'Sam')
  await host.reload()
  expect(await roomLink(host)).toBe(link)
  await expect(host.getByText('1 player in the room')).toBeVisible({timeout: 40_000})
  await host.getByRole('button', {name: /Host view/}).click()
  await waitForPhase(sam, 'ready')
  await buzz(sam)
  await waitForMode(sam, 'result')
})

test('stays calm on a phone that asks for reduced motion', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Calm', OUTCOMES)
  const sam = await openDevice(browser, {...PHONE, reducedMotion: 'reduce'})
  await join(sam, await roomLink(host), 'Sam')
  await host.getByRole('button', {name: /Host view/}).click()
  await waitForPhase(sam, 'ready')

  const picture = () => sam.locator('.stage > canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const before = await picture()
  await sam.waitForTimeout(1000)
  expect(await picture()).toBe(before)

  await buzz(sam)
  await waitForMode(sam, 'reveal')
  await expect(sam.getByText('Drawing...')).toBeVisible()
  await expect(stage(sam)).toHaveAttribute('data-outcome', '')
  await waitForMode(sam, 'result')
  await expect(stage(sam)).toHaveAttribute('data-outcome', (await stage(host).getAttribute('data-outcome'))!)
})

test('a player can turn animations off while joining, and on again with a long press', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Choice', OUTCOMES)
  const sam = await openDevice(browser)
  await sam.goto(await roomLink(host))
  const toggle = sam.getByLabel('Turn off animations on this device')
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await sam.getByLabel('What is your name?').fill('Sam')
  await sam.getByRole('button', {name: 'Join', exact: true}).click()
  await waitForPhase(sam, 'lobby')

  await sam.waitForTimeout(300)
  const picture = () => sam.locator('.stage > canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const still = await picture()
  await sam.waitForTimeout(500)
  expect(await picture()).toBe(still)

  const settings = sam.getByRole('dialog', {name: 'Settings'})
  await buzz(sam)
  await expect(settings).toBeHidden()
  await hold(sam)
  await expect(settings).toBeVisible()
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  await expect.poll(picture).not.toBe(still)

  // An open round closes the settings, and from then on every touch is a tap.
  await host.getByRole('button', {name: /Host view/}).click()
  await waitForPhase(sam, 'ready')
  await expect(settings).toBeHidden()
  await hold(sam)
  await waitForMode(sam, 'result')
  await expect(settings).toBeHidden()

  // Holding the host screen opens the settings instead of the next round.
  await waitForMode(host, 'result')
  await host.waitForTimeout(600)
  await hold(host)
  await expect(host.getByRole('dialog', {name: 'Settings'})).toBeVisible()
  await waitForMode(host, 'result')
})

test('goes full screen and back, without counting as a tap', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Full', ['A'])
  const sam = await openDevice(browser)
  await join(sam, await roomLink(host), 'Sam')
  await host.getByRole('button', {name: /Host view/}).click()
  await waitForPhase(sam, 'ready')
  const isFull = () => sam.evaluate(() => document.fullscreenElement !== null)
  await sam.getByRole('button', {name: 'Full screen'}).click()
  await expect.poll(isFull).toBe(true)
  await sam.getByRole('button', {name: 'Leave full screen'}).click()
  await expect.poll(isFull).toBe(false)
  await waitForPhase(sam, 'ready')
})
