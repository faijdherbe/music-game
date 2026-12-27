import {expect, test, type Page} from '@playwright/test'
import {buzz, createGame, hold, join, openDevice, roomLink, waitForMode, waitForPhase} from './helpers.ts'

/** Remembers the length of every sound that starts. Call this before opening a page. */
const listen = (page: Page) => page.addInitScript(() => {
  const played: number[] = []
  Object.assign(window, {played})
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    played.push(this.buffer?.duration ?? 0)
    return start.apply(this, args)
  }
})
const played = (page: Page) => page.evaluate(() => (window as unknown as {played: number[]}).played)

/** A WAV file with a plain tone. */
const wav = (seconds: number, level = 8000): Buffer => {
  const rate = 8000
  const data = Buffer.alloc(seconds * rate * 2)
  for (let i = 0; i < seconds * rate; i++) data.writeInt16LE(Math.round(Math.sin(i * 0.5) * level), i * 2)
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

test('only the winner hears a sound, and every player picks their own', async ({browser}) => {
  const host = await openDevice(browser)
  const [sam, noor] = [await openDevice(browser), await openDevice(browser)]
  for (const page of [host, sam, noor]) await listen(page)
  await createGame(host, 'Sound', ['A', 'B'])
  const link = await roomLink(host)

  await sam.goto(link)
  await sam.getByRole('button', {name: 'Sound: Arcade rise'}).click()
  await sam.getByRole('button', {name: 'Double bell'}).click()
  await expect.poll(async () => (await played(sam)).length).toBe(1)
  await sam.getByRole('button', {name: 'Close'}).click()
  await expect(sam.getByRole('button', {name: 'Sound: Double bell'})).toBeVisible()
  await sam.getByLabel('What is your name?').fill('Sam')
  await sam.getByRole('button', {name: 'Join', exact: true}).click()
  await join(noor, link, 'Noor')
  await host.getByRole('button', {name: /Host view/}).click()

  await waitForPhase(sam, 'ready')
  await waitForPhase(noor, 'ready')
  await buzz(sam)
  await waitForMode(sam, 'result')
  await waitForMode(noor, 'dimmed')
  const sounds = await played(sam)
  expect(sounds).toHaveLength(2)
  expect(sounds[1]).toBeCloseTo(1.2, 1)
  expect(await played(noor)).toEqual([])
  expect(await played(host)).toEqual([])
})

test('records and uploads an own sound, and still has it after a reload', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Own', ['A'])
  const sam = await openDevice(browser)
  await listen(sam)
  await sam.goto(await roomLink(host))
  await sam.getByRole('button', {name: /^Sound:/}).click()
  const own = sam.getByRole('button', {name: 'My sound', exact: true})
  await expect(own).toBeDisabled()

  await sam.getByRole('button', {name: 'Record', exact: true}).click()
  await expect(sam.getByText('Recording, 3 seconds at most.')).toBeVisible()
  await sam.waitForTimeout(1500)
  await sam.getByRole('button', {name: 'Stop recording'}).click()
  await expect(sam.getByText('Saved as your sound.')).toBeVisible()
  await expect(own).toHaveAttribute('aria-pressed', 'true')

  const upload = (name: string, buffer: Buffer) => sam.getByLabel('Upload a sound').setInputFiles({name, mimeType: 'audio/wav', buffer})
  await upload('broken.wav', Buffer.from('not a sound'))
  await expect(sam.getByText('Your browser cannot play this file.')).toBeVisible()
  await upload('silent.wav', wav(1, 0))
  await expect(sam.getByText('There is nothing to hear')).toBeVisible()
  await upload('long.wav', wav(6))
  await expect(sam.getByText('Saved as your sound.')).toBeVisible()
  await expect.poll(async () => (await played(sam)).at(-1)).toBeCloseTo(3, 1)

  await sam.reload()
  await sam.getByRole('button', {name: 'Sound: My sound'}).click()
  await own.click()
  await expect.poll(async () => (await played(sam)).at(-1)).toBeCloseTo(3, 1)
  await sam.getByRole('button', {name: 'Remove my sound'}).click()
  await expect(own).toBeDisabled()
  await sam.getByRole('button', {name: 'Close'}).click()
  await expect(sam.getByRole('button', {name: 'Sound: Arcade rise'})).toBeVisible()
})

test('a new round closes the settings and stops a recording', async ({browser}) => {
  const host = await openDevice(browser)
  await createGame(host, 'Busy', ['A'])
  const sam = await openDevice(browser)
  await join(sam, await roomLink(host), 'Sam')
  await hold(sam)
  await sam.getByRole('button', {name: 'Record', exact: true}).click()
  await expect(sam.getByText('Recording, 3 seconds at most.')).toBeVisible()
  await host.getByRole('button', {name: /Host view/}).click()
  await waitForPhase(sam, 'ready')
  await expect(sam.getByRole('dialog', {name: 'Settings'})).toBeHidden()
  await buzz(sam)
  await waitForMode(sam, 'result')
  await hold(sam)
  await expect(sam.getByRole('button', {name: 'My sound', exact: true})).toBeDisabled()
  await expect(sam.getByRole('button', {name: 'Record', exact: true})).toBeEnabled()
})
