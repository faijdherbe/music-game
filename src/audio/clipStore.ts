import type {Clip} from './clip.ts'

export type ClipStore = {
  load: () => Promise<Clip | null>
  save: (clip: Clip | null) => Promise<void>
}

const DATABASE = 'buzzer'
const TABLE = 'clips'
const KEY = 'own'

const run = <T>(mode: IDBTransactionMode, action: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore(TABLE)
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => {
      const database = opening.result
      const transaction = database.transaction(TABLE, mode)
      const request = action(transaction.objectStore(TABLE))
      transaction.oncomplete = () => {
        database.close()
        resolve(request.result)
      }
      transaction.onabort = () => {
        database.close()
        reject(transaction.error)
      }
    }
  })

/** Keeps the own sound of the player in this browser. It is never sent anywhere. */
export const browserClipStore: ClipStore = {
  load: async () => {
    const value: unknown = await run('readonly', table => table.get(KEY))
    const {samples, rate} = (value ?? {}) as Partial<Clip>
    return samples instanceof Float32Array && samples.length > 0 && typeof rate === 'number' ? {samples, rate} : null
  },
  save: async clip => {
    if (clip) await run('readwrite', table => table.put(clip, KEY))
    else await run('readwrite', table => table.delete(KEY))
  }
}
