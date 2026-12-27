import {describe, expect, it} from 'vitest'
import {BuzzCollector, CLOCK_TOLERANCE_MS, judgeBuzz, MAX_BUZZ_AGE_MS} from '../../src/domain/buzz.ts'

const READY = 10_000
const buzz = (pressedAt: number | null, round = READY) => ({playerId: 'a', round, pressedAt})

describe('judgeBuzz', () => {
  it('uses the time of the tap, not the time of arrival', () => expect(judgeBuzz(buzz(10_500), READY, 10_700)).toBe(10_500))
  it('falls back to the arrival without a synced clock', () => expect(judgeBuzz(buzz(null), READY, 10_700)).toBe(10_700))
  it('ignores a tap from another round', () => expect(judgeBuzz(buzz(10_500, 5000), READY, 10_700)).toBeNull())
  it('ignores a tap before the round is open', () => expect(judgeBuzz(buzz(READY - CLOCK_TOLERANCE_MS - 1), READY, 10_700)).toBeNull())
  it('forgives a small clock error at the start', () => expect(judgeBuzz(buzz(READY - 10), READY, 10_020)).toBe(READY))
  it('does not believe a tap from the future', () => expect(judgeBuzz(buzz(99_999), READY, 10_700)).toBe(10_700))
  it('limits how far back a tap can claim to be', () => expect(judgeBuzz(buzz(10_001), READY, 15_000)).toBe(15_000 - MAX_BUZZ_AGE_MS))
  it('ignores a time that is not a number', () => expect(judgeBuzz(buzz(NaN), READY, 10_700)).toBeNull())
})

describe('BuzzCollector', () => {
  it('lets the earliest tap win, even when it arrives later', () => {
    const collector = new BuzzCollector()
    expect(collector.add('late', 120)).toBe(true)
    expect(collector.add('early', 100)).toBe(false)
    expect(collector.winner()).toBe('early')
  })

  it('does not reward tapping again', () => {
    const collector = new BuzzCollector()
    collector.add('a', 100)
    collector.add('a', 300)
    collector.add('b', 150)
    expect(collector.winner()).toBe('a')
  })

  it('settles an exact tie at random', () => {
    const collector = new BuzzCollector()
    collector.add('a', 100)
    collector.add('b', 100)
    expect(collector.winner(() => 0)).toBe('a')
    expect(collector.winner(() => 0.99)).toBe('b')
  })

  it('has no winner without taps', () => expect(new BuzzCollector().winner()).toBeNull())
})
