import {describe, expect, it} from 'vitest'
import {drawOutcome, REVEAL_STEPS_MS, revealDuration, revealIndex} from '../../src/domain/draw.ts'

const steps = [0, 0.1, 0.25, 0.5, 0.75, 0.99, 1]

describe('drawOutcome', () => {
  it('stays in range for every random value', () => {
    for (const value of steps) {
      const index = drawOutcome(4, 2, false, () => value)
      expect(index).toBeGreaterThanOrEqual(0)
      expect(index).toBeLessThan(4)
    }
  })

  it('can repeat without the rule', () => expect(drawOutcome(4, 0, false, () => 0)).toBe(0))

  it('never repeats with the rule, and still reaches every other outcome', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 100; i++) seen.add(drawOutcome(4, 2, true, () => i / 100))
    expect([...seen].sort()).toEqual([0, 1, 3])
  })

  it('takes turns with two outcomes and the rule', () => {
    expect(drawOutcome(2, 0, true, () => 0.9)).toBe(1)
    expect(drawOutcome(2, 1, true, () => 0.9)).toBe(0)
  })

  it('allows a repeat when there is only one outcome', () => expect(drawOutcome(1, 0, true)).toBe(0))
  it('refuses an empty draw', () => expect(() => drawOutcome(0, null, true)).toThrow())
})

describe('reveal', () => {
  it('skips the draw for a classic game', () => expect(revealDuration(1)).toBe(0))

  it('slows down and never changes much faster than three times per second', () => {
    expect([...REVEAL_STEPS_MS].sort((a, b) => a - b)).toEqual(REVEAL_STEPS_MS)
    expect(Math.min(...REVEAL_STEPS_MS)).toBeGreaterThanOrEqual(300)
  })

  it.each([2, 3, 4, 5, 12])('ends on the drawn outcome with %i outcomes', count => {
    for (let outcome = 0; outcome < count; outcome++) {
      expect(revealIndex(revealDuration(count), outcome, count)).toBe(outcome)
      expect(revealIndex(revealDuration(count) - 1, outcome, count)).toBe(outcome)
    }
  })

  it('changes with every step and passes all colors of four outcomes', () => {
    const seen: number[] = []
    for (let time = 0; time < revealDuration(4); time += 10) {
      const index = revealIndex(time, 1, 4)
      if (seen.at(-1) !== index) seen.push(index)
    }
    expect(seen).toEqual([2, 3, 0, 1, 2, 3, 0, 1])
  })

  it('stays in range before the start', () => expect(revealIndex(-50, 0, 3)).toBeGreaterThanOrEqual(0))
})
