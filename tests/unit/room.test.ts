import {describe, expect, it} from 'vitest'
import {calmView, isNewWin, parseRoomState, phaseAt, tapsCountAtOnce, viewAt} from '../../src/domain/room.ts'
import {PROTOCOL_VERSION, type Outcome, type RoomState, type Round} from '../../src/domain/types.ts'

const outcomes: Outcome[] = ['Title', 'Artist'].map((label, i) => ({id: `${i}`, label, color: i ? 'blue' : 'yellow', animation: i ? 'karaoke' : 'spectrum'}))
const open: Round = {readyAt: 1000, winner: null, outcomeIndex: null, revealAt: null, resultAt: null}
const won: Round = {...open, winner: {id: 'sam', name: 'Sam'}, outcomeIndex: 1, revealAt: 2000, resultAt: 5000}
const room = (round: Round | null): RoomState => ({protocol: PROTOCOL_VERSION, gameName: 'Quiz', outcomes, round})

describe('phaseAt', () => {
  it.each([
    [room(null), 0, 'lobby'],
    [room(open), 999, 'starting'],
    [room(open), 1000, 'ready'],
    [room(won), 4999, 'revealing'],
    [room(won), 5000, 'result']
  ] as const)('follows from the state and the clock (%#)', (state, now, phase) => expect(phaseAt(state, now)).toBe(phase))
})

describe('viewAt', () => {
  it('shows the winner and the host the same outcome at every moment', () => {
    for (let now = 2000; now < 6000; now += 50) {
      expect(viewAt(room(won), now, 'player', 'sam').outcome).toEqual(viewAt(room(won), now, 'host', 'host').outcome)
    }
  })

  it('shows the name on the host only', () => {
    expect(viewAt(room(won), 5000, 'host', 'host')).toEqual({mode: 'result', outcome: outcomes[1], winnerName: 'Sam'})
    expect(viewAt(room(won), 5000, 'player', 'sam')).toEqual({mode: 'result', outcome: outcomes[1], winnerName: null})
  })

  it('dims everyone else without giving away the outcome', () => {
    for (const now of [2000, 5000]) expect(viewAt(room(won), now, 'player', 'noor')).toEqual({mode: 'dimmed', outcome: null, winnerName: null})
  })

  it('waits before there is a winner', () => expect(viewAt(room(open), 3000, 'player', 'sam').mode).toBe('idle'))
})

describe('calmView', () => {
  it('hides the changing outcomes during the draw, and keeps the result', () => {
    expect(calmView(viewAt(room(won), 2500, 'host', 'host'))).toEqual({mode: 'reveal', outcome: null, winnerName: 'Sam'})
    expect(calmView(viewAt(room(won), 5000, 'player', 'sam')).outcome).toEqual(outcomes[1])
  })
})

describe('isNewWin', () => {
  it('is true on the device of the winner, with and without a draw', () => {
    expect(isNewWin('player', 'idle', 'reveal')).toBe(true)
    expect(isNewWin('player', 'idle', 'result')).toBe(true)
  })

  it('is false for others, for the host view, and a second time in the same round', () => {
    expect(isNewWin('player', 'idle', 'dimmed')).toBe(false)
    expect(isNewWin('host', 'idle', 'reveal')).toBe(false)
    expect(isNewWin('player', 'reveal', 'result')).toBe(false)
  })

  it('is false after a reload in the middle of a result', () => expect(isNewWin('player', null, 'result')).toBe(false))
})

describe('tapsCountAtOnce', () => {
  it('only for a player in an open round', () => {
    expect(tapsCountAtOnce('player', 'ready')).toBe(true)
    expect(tapsCountAtOnce('host', 'ready')).toBe(false)
    for (const phase of ['lobby', 'starting', 'revealing', 'result'] as const) expect(tapsCountAtOnce('player', phase)).toBe(false)
  })
})

describe('parseRoomState', () => {
  it.each([room(null), room(open), room(won)])('accepts valid state (%#)', state => expect(parseRoomState(JSON.parse(JSON.stringify(state)))).toEqual({ok: true, state}))
  it('recognizes another version', () => expect(parseRoomState({...room(null), protocol: 99})).toEqual({ok: false, reason: 'version'}))

  it.each([
    null,
    'text',
    {...room(null), outcomes: []},
    {...room(null), round: 'x'},
    room({...won, outcomeIndex: 7}),
    room({...open, readyAt: 'soon' as never}),
    room({...won, winner: {id: 1, name: 'Sam'} as never})
  ])('refuses broken state (%#)', value => expect(parseRoomState(value).ok).toBe(false))
})
