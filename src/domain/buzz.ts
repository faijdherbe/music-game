import type {Buzz} from './types.ts'
import type {Random} from './game.ts'

/** How long the host waits after the first tap for taps that arrive later. */
export const BUZZ_WINDOW_MS = 150

/** Slack for the measurement error in clock synchronization. */
export const CLOCK_TOLERANCE_MS = 30

/** A tap cannot claim to be older than this. */
export const MAX_BUZZ_AGE_MS = 1500

/**
 * Returns the time a tap competes with, or null when it does not count.
 * Times in the future or too far back are clamped, so a wrong clock cannot win a round.
 */
export const judgeBuzz = (buzz: Buzz, readyAt: number, receivedAt: number): number | null => {
  if (buzz.round !== readyAt || receivedAt < readyAt - CLOCK_TOLERANCE_MS) return null
  const claimed = buzz.pressedAt ?? receivedAt
  if (!Number.isFinite(claimed) || claimed < readyAt - CLOCK_TOLERANCE_MS) return null
  return Math.max(readyAt, receivedAt - MAX_BUZZ_AGE_MS, Math.min(claimed, receivedAt))
}

/** Collects the taps of one round and picks the earliest. */
export class BuzzCollector {
  private readonly times = new Map<string, number>()

  /** Returns true for the first valid tap of the round. */
  add(playerId: string, time: number): boolean {
    const first = this.times.size === 0
    this.times.set(playerId, Math.min(time, this.times.get(playerId) ?? Infinity))
    return first
  }

  /** The player with the earliest tap. Exact ties are settled at random. */
  winner(random: Random = Math.random): string | null {
    const earliest = Math.min(...this.times.values())
    const tied = [...this.times].filter(([, time]) => time === earliest).map(([id]) => id)
    return tied[Math.min(tied.length - 1, Math.floor(random() * tied.length))] ?? null
  }
}
