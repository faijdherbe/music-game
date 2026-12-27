import type {Random} from './game.ts'

/** Draws an outcome. With noRepeat the previous outcome is excluded when there is an alternative. */
export const drawOutcome = (count: number, previous: number | null, noRepeat: boolean, random: Random = Math.random): number => {
  if (count < 1) throw new Error('A draw needs at least one outcome')
  const candidates = Array.from({length: count}, (_, i) => i).filter(i => !(noRepeat && count > 1 && i === previous))
  return candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))]!
}

/** Duration of each step of the draw. It slows down, and never goes much faster than three changes per second. */
export const REVEAL_STEPS_MS: readonly number[] = [300, 310, 330, 370, 430, 520, 640]

/** Short pause on the winning color before the result appears in full. */
export const REVEAL_HOLD_MS = 300

export const revealDuration = (count: number): number => (count > 1 ? REVEAL_STEPS_MS.reduce((sum, ms) => sum + ms, 0) + REVEAL_HOLD_MS : 0)

/** The outcome on screen at a point in the draw. Always ends on the drawn outcome. */
export const revealIndex = (elapsed: number, outcome: number, count: number): number => {
  let step = 0
  let until = 0
  for (const ms of REVEAL_STEPS_MS) {
    until += ms
    if (elapsed < until) break
    step++
  }
  const remaining = REVEAL_STEPS_MS.length - step
  return (((outcome - remaining) % count) + count) % count
}
