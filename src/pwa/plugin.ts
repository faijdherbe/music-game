import {createHash} from 'node:crypto'
import {readdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import type {Plugin} from 'vite'

const WORKER = 'sw.js'

/** The files that the app needs offline. The page itself is stored under its folder. */
export const offlineFiles = (files: readonly string[]): string[] =>
  files
    .map(file => file.replaceAll('\\', '/'))
    .filter(file => file !== WORKER && !file.startsWith('screenshots/'))
    .map(file => (file === 'index.html' ? './' : `./${file}`))
    .sort()

export const fillWorker = (source: string, version: string, files: readonly string[]): string =>
  source.replace('__VERSION__', () => version).replace('__FILES__', () => JSON.stringify(files))

/** Writes the service worker after a build. Every change in a file gives a new version. */
export const serviceWorker = (): Plugin => {
  let outDir = ''
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved: config => {
      outDir = resolve(config.root, config.build.outDir)
    },
    writeBundle: () => {
      const source = readFileSync(new URL('./worker.js', import.meta.url), 'utf8')
      const files = readdirSync(outDir, {recursive: true, withFileTypes: true})
        .filter(entry => entry.isFile())
        .map(entry => join(entry.parentPath, entry.name).slice(outDir.length + 1))
        .sort()
      const hash = createHash('sha256').update(source)
      for (const file of files) {
        if (file !== WORKER) hash.update(file).update(readFileSync(join(outDir, file)))
      }
      writeFileSync(join(outDir, WORKER), fillWorker(source, hash.digest('hex').slice(0, 12), offlineFiles(files)))
    }
  }
}
