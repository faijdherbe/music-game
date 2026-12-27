import {BUZZ_WINDOW_MS, BuzzCollector, judgeBuzz} from '../domain/buzz.ts'
import {drawOutcome, revealDuration} from '../domain/draw.ts'
import type {Random} from '../domain/game.ts'
import {phaseAt} from '../domain/room.ts'
import {PROTOCOL_VERSION, type Buzz, type Game, type Player, type RoomState} from '../domain/types.ts'
import type {HostTransport} from '../network/transport.ts'

/** Time for every screen to receive the new round before taps count. */
export const START_DELAY_MS = 700

/** Ignores taps on the host right after the result, so nobody skips it by accident. */
export const RESULT_GRACE_MS = 500

type Options = {
  now?: () => number
  random?: Random
}

/** Runs the game on the host: opens rounds, decides who was first and draws the outcome. */
export class HostGame {
  state: RoomState
  players: Player[] = []
  /** Set when the host plays along on this device. */
  self: Player | null = null

  private collector = new BuzzCollector()
  private timer: ReturnType<typeof setTimeout> | undefined
  private previous: number | null = null
  private listeners = new Set<() => void>()
  private readonly now: () => number
  private readonly random: Random

  constructor(
    private readonly game: Game,
    private readonly transport: HostTransport,
    {now = Date.now, random = Math.random}: Options = {}
  ) {
    this.now = now
    this.random = random
    this.state = {protocol: PROTOCOL_VERSION, gameName: game.name, outcomes: game.outcomes, round: null}
    transport.onPlayers(players => {
      this.players = players
      this.emit()
    })
    transport.onBuzz(buzz => this.receive(buzz))
    transport.publish(this.state)
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  setNoRepeat(noRepeat: boolean): void {
    this.game.noRepeat = noRepeat
  }

  /** Starts the game. Pass a name to play along on this device. */
  start(name: string | null): void {
    this.self = name ? {id: this.transport.selfId, name} : null
    this.openRound()
  }

  /** Opens the next round, once the result has been on screen for a moment. */
  next(): boolean {
    const {round} = this.state
    if (!round || round.resultAt === null || this.now() < round.resultAt + RESULT_GRACE_MS) return false
    this.openRound()
    return true
  }

  /** Back to game setup. The room stays open. */
  stop(): void {
    clearTimeout(this.timer)
    this.self = null
    this.update(null)
  }

  /** A tap by the host on this device. It competes under the same rules as every other tap. */
  buzz(pressedAt: number): void {
    const {round} = this.state
    if (round && this.self) this.receive({playerId: this.self.id, round: round.readyAt, pressedAt})
  }

  async close(): Promise<void> {
    clearTimeout(this.timer)
    this.listeners.clear()
    await this.transport.leave()
  }

  private openRound(): void {
    clearTimeout(this.timer)
    this.collector = new BuzzCollector()
    this.update({readyAt: this.now() + START_DELAY_MS, winner: null, outcomeIndex: null, revealAt: null, resultAt: null})
  }

  private receive(buzz: Buzz): void {
    const {round} = this.state
    const receivedAt = this.now()
    if (!round || round.winner || !this.find(buzz.playerId)) return
    const time = judgeBuzz(buzz, round.readyAt, receivedAt)
    if (time === null) return
    if (this.collector.add(buzz.playerId, time)) this.timer = setTimeout(() => this.decide(), BUZZ_WINDOW_MS)
  }

  private find(playerId: string): Player | null {
    return this.self?.id === playerId ? this.self : (this.players.find(player => player.id === playerId) ?? null)
  }

  private decide(): void {
    const {round, outcomes} = this.state
    const winnerId = this.collector.winner(this.random)
    // Someone who left within the window still wins, so the round never gets stuck.
    const winner = winnerId === null ? null : (this.find(winnerId) ?? {id: winnerId, name: '?'})
    if (!round || !winner || phaseAt(this.state, this.now()) !== 'ready') return
    const outcomeIndex = drawOutcome(outcomes.length, this.previous, this.game.noRepeat, this.random)
    this.previous = outcomeIndex
    const revealAt = this.now()
    this.update({...round, winner, outcomeIndex, revealAt, resultAt: revealAt + revealDuration(outcomes.length)})
  }

  private update(round: RoomState['round']): void {
    this.state = {...this.state, round}
    this.transport.publish(this.state)
    this.emit()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}
