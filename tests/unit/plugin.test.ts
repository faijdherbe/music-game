import {readFileSync} from 'node:fs'
import {describe, expect, it} from 'vitest'
import {fillWorker, offlineFiles} from '../../src/pwa/plugin.ts'

const read = (file: string): Buffer => readFileSync(new URL(`../../${file}`, import.meta.url))

describe('service worker build', () => {
  it('stores the whole app, but not the worker or the screenshots', () => {
    expect(offlineFiles(['sw.js', 'index.html', 'screenshots/result.png', 'icon.svg', 'assets\\index.js'])).toEqual(['./', './assets/index.js', './icon.svg'])
  })

  it('fills in every placeholder', () => {
    const worker = fillWorker(read('src/pwa/worker.js').toString(), 'abc', ['./', './$&.js'])
    expect(worker).toContain("PREFIX + 'abc'")
    expect(worker).toContain('const FILES = ["./","./$&.js"]')
    expect(worker).not.toMatch(/__[A-Z]+__/)
  })
})

describe('manifest', () => {
  type Image = {src: string; sizes: string; type: string; purpose?: string}
  const manifest = JSON.parse(read('public/manifest.webmanifest').toString()) as {icons: Image[]; screenshots: Image[]}

  it('lists images that exist in the stated size', () => {
    for (const {src, sizes, type} of [...manifest.icons, ...manifest.screenshots]) {
      const file = read(`public/${src}`)
      if (type === 'image/png') expect(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, src).toBe(sizes)
    }
  })

  it('has the icons that browsers need to install the app', () => {
    const has = (sizes: string, purpose?: string): boolean => manifest.icons.some(icon => icon.sizes === sizes && icon.purpose === purpose)
    expect(has('192x192') && has('512x512') && has('512x512', 'maskable')).toBe(true)
  })
})
