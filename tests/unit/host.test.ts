import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {BUZZ_WINDOW_MS} from '../../src/domain/buzz.ts'
import {revealDuration} from '../../src/domain/draw.ts'
import {phaseAt} from '../../src/domain/room.ts'
import type {Buzz, Game, Player, RoomState} from '../../src/domain/types.ts'
import type {HostTransport} from '../../src/network/transport.ts'
import {HostGame, RESULT_GRACE_MS, START_DELAY_MS} from '../../src/play/host.ts'

const makeGame = (count: number, noRepeat = true): Game => ({
  id: 'g',
  name: 'Quiz',
  noRepeat,
  outcomes: Array.from({length: count}, (_, i) => ({id: `${i}`, label: `Outcome ${i}`, color: 'yellow', animation: 'plasma'}))
})

const setup = (count = 4, {noRepeat = true, random = () => 0} = {}) => {
  const published: RoomState[] = []
  let players: (players: Player[]) => void = () => {}
  let receive: (buzz: Buzz) => void = () => {}
  const leave = vi.fn(async () => {})
  const transport: HostTransport = {
    roomId: 'room',
    selfId: 'host',
    publish: state => published.push(state),
    onPlayers: handler => (players = handler),
    onBuzz: handler => (receive = handler),
    onProblem: () => {},
    leave
  }
  const host = new HostGame(makeGame(count, noRepeat), transport, {random})
  players([{id: 'sam', name: 'Sam'}, {id: 'noor', name: 'Noor'}])
  const tap = (playerId: string, pressedAt: number | null = Date.now()): void => receive({playerId, round: host.state.round?.readyAt ?? 0, pressedAt})
  const phase = () => phaseAt(host.state, Date.now())
  const playRound = (playerId: string): void => {
    vi.advanceTimersByTime(START_DELAY_MS)
    tap(playerId)
    vi.advanceTimersByTime(BUZZ_WINDOW_MS + revealDuration(count))
  }
  return {host, published, tap, phase, playRound, leave, setPlayers: (list: Player[]) => players(list), receive: (buzz: Buzz) => receive(buzz)}
}

beforeEach(() => vi.useFakeTimers({now: 1_000_000}))
afterEach(() => vi.useRealTimers())

describe('HostGame', () => {
  it('starts in game setup and shares that right away', () => {
    const {published, phase} = setup()
    expect(phase()).toBe('lobby')
    expect(published).toHaveLength(1)
  })

  it('plays a full round', () => {
    const {host, tap, phase, published} = setup()
    host.start(null)
    expect(phase()).toBe('starting')
    vi.advanceTimersByTime(START_DELAY_MS)
    expect(phase()).toBe('ready')
    tap('sam')
    expect(phase()).toBe('ready')
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    expect(phase()).toBe('revealing')
    expect(host.state.round?.winner).toEqual({id: 'sam', name: 'Sam'})
    vi.advanceTimersByTime(revealDuration(4))
    expect(phase()).toBe('result')
    expect(published.at(-1)).toEqual(host.state)
  })

  it('goes straight to the result in a classic game', () => {
    const {host, tap, phase} = setup(1)
    host.start(null)
    vi.advanceTimersByTime(START_DELAY_MS)
    tap('sam')
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    expect(phase()).toBe('result')
    expect(host.state.round?.outcomeIndex).toBe(0)
  })

  it('lets an earlier tap win when its message is slower', () => {
    const {host, tap} = setup()
    host.start(null)
    vi.advanceTimersByTime(START_DELAY_MS + 500)
    tap('noor', Date.now())
    vi.advanceTimersByTime(80)
    tap('sam', Date.now() - 120)
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    expect(host.state.round?.winner?.id).toBe('sam')
  })

  it('ignores taps that are too early, too late, from before or from strangers', () => {
    const {host, tap, receive} = setup()
    tap('sam')
    host.start(null)
    tap('sam')
    vi.advanceTimersByTime(START_DELAY_MS)
    receive({playerId: 'sam', round: 1, pressedAt: Date.now()})
    tap('stranger')
    vi.advanceTimersByTime(BUZZ_WINDOW_MS * 2)
    expect(host.state.round?.winner).toBeNull()
    tap('sam')
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    tap('noor', Date.now() - 1000)
    vi.advanceTimersByTime(BUZZ_WINDOW_MS * 2)
    expect(host.state.round?.winner?.id).toBe('sam')
  })

  it('does not get stuck when the winner leaves right after tapping', () => {
    const {host, tap, setPlayers, phase} = setup()
    host.start(null)
    vi.advanceTimersByTime(START_DELAY_MS)
    tap('sam')
    setPlayers([])
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    expect(phase()).toBe('revealing')
  })

  it('only opens the next round after the result, with a short grace period', () => {
    const {host, playRound} = setup()
    expect(host.next()).toBe(false)
    host.start(null)
    expect(host.next()).toBe(false)
    playRound('sam')
    expect(host.next()).toBe(false)
    vi.advanceTimersByTime(RESULT_GRACE_MS)
    expect(host.next()).toBe(true)
    expect(host.state.round?.winner).toBeNull()
  })

  it.each([true, false])('respects the rule about repeats (%s)', noRepeat => {
    const {host, playRound} = setup(4, {noRepeat})
    const drawn: (number | null | undefined)[] = []
    host.start(null)
    for (let i = 0; i < 4; i++) {
      playRound('sam')
      drawn.push(host.state.round?.outcomeIndex)
      vi.advanceTimersByTime(RESULT_GRACE_MS)
      host.next()
    }
    expect(drawn).toEqual(noRepeat ? [0, 1, 0, 1] : [0, 0, 0, 0])
  })

  it('lets the host play along without an advantage', () => {
    const {host, tap} = setup()
    host.start('Jo')
    vi.advanceTimersByTime(START_DELAY_MS + 300)
    host.buzz(Date.now())
    vi.advanceTimersByTime(50)
    tap('sam', Date.now() - 60)
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    expect(host.state.round?.winner?.id).toBe('sam')
  })

  it('lets a host that plays along win', () => {
    const {host} = setup()
    host.start('Jo')
    vi.advanceTimersByTime(START_DELAY_MS)
    host.buzz(Date.now())
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    expect(host.state.round?.winner).toEqual({id: 'host', name: 'Jo'})
  })

  it('ignores taps by a host that only watches', () => {
    const {host} = setup()
    host.start(null)
    vi.advanceTimersByTime(START_DELAY_MS)
    host.buzz(Date.now())
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    expect(host.state.round?.winner).toBeNull()
  })

  it('returns to game setup, also in the middle of a round', () => {
    const {host, tap, phase} = setup()
    host.start('Jo')
    vi.advanceTimersByTime(START_DELAY_MS)
    tap('sam')
    host.stop()
    vi.advanceTimersByTime(BUZZ_WINDOW_MS)
    expect(phase()).toBe('lobby')
    expect(host.self).toBeNull()
  })

  it('leaves the room when it closes', async () => {
    const {host, leave} = setup()
    await host.close()
    expect(leave).toHaveBeenCalledOnce()
  })
})
