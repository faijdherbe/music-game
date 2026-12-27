import {parseRoomState, phaseAt} from '../domain/room.ts'
import type {RoomState} from '../domain/types.ts'
import {HostClock} from '../network/clock.ts'
import type {PlayerTransport} from '../network/transport.ts'

const SYNC_BURST = 6
const SYNC_INTERVAL_MS = 15_000

/** If the host has not reacted by now, the player may tap again. */
export const RETRY_AFTER_MS = 1200

/** Follows the host on the device of a player. */
export class PlayerGame {
  state: RoomState | null = null
  hostPresent = false
  outdated = false

  private readonly clock = new HostClock()
  private readonly listeners = new Set<() => void>()
  private pressed: {round: number; at: number} | null = null
  private syncTimer: ReturnType<typeof setInterval> | undefined
  private closed = false

  constructor(
    private readonly transport: PlayerTransport,
    private readonly localNow: () => number = Date.now
  ) {
    transport.onState(value => {
      const parsed = parseRoomState(value)
      this.outdated = !parsed.ok && parsed.reason === 'version'
      if (parsed.ok) this.state = parsed.state
      this.emit()
    })
    transport.onHostPresence(present => {
      const returned = present && !this.hostPresent
      this.hostPresent = present
      if (returned) void this.sync(true)
      this.emit()
    })
    this.syncTimer = setInterval(() => void this.sync(false), SYNC_INTERVAL_MS)
  }

  get id(): string {
    return this.transport.selfId
  }

  /** The current time on the host clock. */
  now(): number {
    return this.clock.toHostTime(this.localNow())
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  setName(name: string): void {
    this.transport.setName(name)
  }

  /** Sends a tap. Returns false when the tap does not count right now. */
  buzz(pressedAt: number): boolean {
    const local = this.localNow()
    const round = this.state?.round
    if (!this.state || !round || !this.hostPresent || phaseAt(this.state, this.now()) !== 'ready') return false
    if (this.pressed?.round === round.readyAt && local - this.pressed.at < RETRY_AFTER_MS) return false
    this.pressed = {round: round.readyAt, at: local}
    this.transport.sendBuzz(round.readyAt, this.clock.synced ? this.clock.toHostTime(pressedAt) : null)
    return true
  }

  /** Measures the clock difference. Start fresh after the device may have been asleep. */
  async sync(fresh: boolean): Promise<void> {
    if (!this.hostPresent) return
    for (let i = 0; i < SYNC_BURST && !this.closed; i++) {
      const sentAt = this.localNow()
      try {
        const hostTime = await this.transport.askTime()
        // Keep the old estimate until there is a new one, so screens do not jump.
        if (fresh && i === 0) this.clock.reset()
        this.clock.add(sentAt, hostTime, this.localNow())
      } catch {
        // The host is unreachable for a moment. The next burst tries again.
        return
      }
    }
  }

  async close(): Promise<void> {
    this.closed = true
    clearInterval(this.syncTimer)
    this.listeners.clear()
    await this.transport.leave()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}
