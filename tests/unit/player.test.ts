import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {PROTOCOL_VERSION, type RoomState} from '../../src/domain/types.ts'
import type {PlayerTransport} from '../../src/network/transport.ts'
import {PlayerGame, RETRY_AFTER_MS} from '../../src/play/player.ts'

const HOST_AHEAD = 5000

const roomState = (readyAt: number): RoomState => ({
  protocol: PROTOCOL_VERSION,
  gameName: 'Quiz',
  outcomes: [{id: 'a', label: 'A', color: 'red', animation: 'tunnel'}],
  round: {readyAt, winner: null, outcomeIndex: null, revealAt: null, resultAt: null}
})

const setup = () => {
  let onState: (state: unknown) => void = () => {}
  let onHost: (present: boolean) => void = () => {}
  const sendBuzz = vi.fn()
  const askTime = vi.fn(async () => Date.now() + HOST_AHEAD)
  const transport: PlayerTransport = {
    selfId: 'sam',
    setName: vi.fn(),
    onState: handler => (onState = handler),
    onHostPresence: handler => (onHost = handler),
    onProblem: () => {},
    sendBuzz,
    askTime,
    leave: async () => {}
  }
  const player = new PlayerGame(transport)
  return {player, sendBuzz, askTime, onState: (state: unknown) => onState(state), onHost: (present: boolean) => onHost(present)}
}

beforeEach(() => vi.useFakeTimers({now: 1_000_000}))
afterEach(() => vi.useRealTimers())

describe('PlayerGame', () => {
  it('sends the time of the tap on the host clock', async () => {
    const {player, sendBuzz, onState, onHost} = setup()
    onHost(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(player.now()).toBe(Date.now() + HOST_AHEAD)
    const readyAt = Date.now() + HOST_AHEAD
    onState(roomState(readyAt))
    vi.advanceTimersByTime(300)
    expect(player.buzz(Date.now() - 40)).toBe(true)
    expect(sendBuzz).toHaveBeenCalledWith(readyAt, Date.now() - 40 + HOST_AHEAD)
    await player.close()
  })

  it('sends one tap per round, and allows a retry when nothing happens', async () => {
    const {player, sendBuzz, onState, onHost} = setup()
    onHost(true)
    await vi.advanceTimersByTimeAsync(0)
    onState(roomState(Date.now() + HOST_AHEAD))
    expect(player.buzz(Date.now())).toBe(true)
    expect(player.buzz(Date.now())).toBe(false)
    vi.advanceTimersByTime(RETRY_AFTER_MS)
    expect(player.buzz(Date.now())).toBe(true)
    onState(roomState(player.now()))
    expect(player.buzz(Date.now())).toBe(true)
    expect(sendBuzz).toHaveBeenCalledTimes(3)
    await player.close()
  })

  it('does not count a tap before the round, without a round or without a host', async () => {
    const {player, sendBuzz, onState, onHost} = setup()
    expect(player.buzz(Date.now())).toBe(false)
    onHost(true)
    await vi.advanceTimersByTimeAsync(0)
    onState({...roomState(0), round: null})
    expect(player.buzz(Date.now())).toBe(false)
    onState(roomState(player.now() + 500))
    expect(player.buzz(Date.now())).toBe(false)
    onHost(false)
    vi.advanceTimersByTime(600)
    expect(player.buzz(Date.now())).toBe(false)
    expect(sendBuzz).not.toHaveBeenCalled()
    await player.close()
  })

  it('notices another version and keeps the last valid state', async () => {
    const {player, onState} = setup()
    onState(roomState(1))
    onState({protocol: 99})
    expect(player.outdated).toBe(true)
    onState('nonsense')
    expect(player.outdated).toBe(false)
    expect(player.state?.round?.readyAt).toBe(1)
    await player.close()
  })

  it('survives a host that does not answer', async () => {
    const {player, askTime, onHost} = setup()
    askTime.mockRejectedValue(new Error('timeout'))
    onHost(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(player.now()).toBe(Date.now())
    await player.close()
  })
})
