import {describe, expect, it} from 'vitest'
import {hostIdOf} from '../../src/network/roomId.ts'
import {formatRoute, joinLink, parseRoute, type Route} from '../../src/screens/routes.ts'

const roomId = `abc123~${'A1b2C3d4E5f6G7h8I9j0K1'}`

describe('routes', () => {
  it.each<Route>([{name: 'games'}, {name: 'edit', gameId: null}, {name: 'edit', gameId: 'x1'}, {name: 'host', gameId: 'x1'}, {name: 'join', roomId}])('reads back what it writes (%#)', route => {
    expect(parseRoute(formatRoute(route))).toEqual(route)
  })

  it.each(['#join=', '#join=nope', '#host', '#whatever=1', ''])('falls back to the games for %s', hash => expect(parseRoute(hash)).toEqual({name: 'games'}))

  it('keeps the folder of the site in the link and the room behind the #', () => {
    const link = new URL(joinLink(roomId, 'https://example.com/some-folder/#host=x1'))
    expect(link.pathname).toBe('/some-folder/')
    expect(link.hash).toBe(`#join=${roomId}`)
  })
})

describe('hostIdOf', () => {
  it('finds the host in the room id', () => expect(hostIdOf(roomId)).toBe('A1b2C3d4E5f6G7h8I9j0K1'))
  it('refuses a room without a host', () => expect(hostIdOf('abc123')).toBeNull())
})
