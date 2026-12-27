import {beforeEach, describe, expect, it} from 'vitest'
import type {Game} from '../../src/domain/types.ts'
import {Store} from '../../src/storage/store.ts'

const game = (id: string, name = 'Quiz'): Game => ({id, name, noRepeat: true, outcomes: [{id: 'o', label: 'A', color: 'red', animation: 'tunnel'}]})

const memoryStorage = () => {
  const values = new Map<string, string>()
  return {values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value)}
}

describe('Store', () => {
  let storage: ReturnType<typeof memoryStorage>
  let store: Store
  beforeEach(() => {
    storage = memoryStorage()
    store = new Store(storage)
  })

  it('starts empty', () => expect(store.games()).toEqual([]))

  it('adds, changes and deletes games, also for the next visit', () => {
    store.saveGame(game('a'))
    store.saveGame(game('b'))
    store.saveGame(game('a', 'Changed'))
    expect(new Store(storage).games().map(g => g.name)).toEqual(['Changed', 'Quiz'])
    store.deleteGame('a')
    expect(store.game('a')).toBeNull()
    expect(store.game('b')).not.toBeNull()
  })

  it('skips damaged games and keeps the rest', () => {
    storage.setItem('buzzer.games.v1', JSON.stringify([game('a'), {id: 'broken'}, null]))
    expect(store.games().map(g => g.id)).toEqual(['a'])
  })

  it('survives content that is not JSON', () => {
    storage.setItem('buzzer.games.v1', '{oops')
    expect(store.games()).toEqual([])
  })

  it('keeps the room name of a game, and gives every game its own', () => {
    const room = store.roomFor('a')
    expect(new Store(storage).roomFor('a')).toBe(room)
    expect(store.roomFor('b')).not.toBe(room)
  })

  it('remembers the player name', () => {
    store.savePlayerName('Sam')
    expect(new Store(storage).playerName()).toBe('Sam')
  })

  it('remembers whether animations are off, and knows when nobody chose', () => {
    expect(store.calm()).toBeNull()
    store.saveCalm(false)
    expect(new Store(storage).calm()).toBe(false)
  })

  it('remembers the chosen sound, and ignores one it does not know', () => {
    expect(store.sound()).toBeNull()
    store.saveSound('bell')
    expect(new Store(storage).sound()).toBe('bell')
    storage.setItem('buzzer.sound.v1', '"trombone"')
    expect(store.sound()).toBeNull()
  })

  it.each([null, {getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('full') }}])('works for one session without storage (%#)', broken => {
    const fallback = new Store(broken)
    fallback.saveGame(game('a'))
    expect(fallback.games()).toHaveLength(1)
  })
})
