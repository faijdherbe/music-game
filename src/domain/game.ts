import {ANIMATION_IDS, COLOR_IDS, type Game, type Outcome} from './types.ts'

export const MAX_OUTCOMES = 12
export const MAX_NAME_LENGTH = 24

export type Random = () => number

export const createId = (random: Random = Math.random): string =>
  Array.from({length: 12}, () => Math.floor(random() * 36).toString(36)).join('')

/** Collapses whitespace and limits the length. */
export const cleanName = (value: string): string => value.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH)

/** Creates an outcome with the first color and animation that are still unused. */
export const createOutcome = (existing: readonly Outcome[], label = ''): Outcome => {
  const position = existing.length
  const color = COLOR_IDS.find(id => !existing.some(o => o.color === id)) ?? COLOR_IDS[position % COLOR_IDS.length]!
  const animation = ANIMATION_IDS.find(id => !existing.some(o => o.animation === id)) ?? ANIMATION_IDS[position % ANIMATION_IDS.length]!
  return {id: createId(), label, color, animation}
}

export const createGame = (): Game => ({id: createId(), name: '', outcomes: [createOutcome([], 'First!')], noRepeat: true})

export const isClassic = (outcomes: readonly Outcome[]): boolean => outcomes.length === 1

export type GameProblem = 'name' | 'outcomes' | 'label'

/** Returns the first problem, or null when the game can be played. */
export const findProblem = (game: Game): GameProblem | null => {
  if (!cleanName(game.name)) return 'name'
  if (game.outcomes.length < 1 || game.outcomes.length > MAX_OUTCOMES) return 'outcomes'
  if (game.outcomes.some(o => !cleanName(o.label))) return 'label'
  return null
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

export const parseOutcome = (value: unknown): Outcome | null => {
  if (!isRecord(value)) return null
  const {id, label, color, animation} = value
  if (typeof id !== 'string' || typeof label !== 'string') return null
  const knownColor = COLOR_IDS.find(c => c === color)
  const knownAnimation = ANIMATION_IDS.find(a => a === animation)
  if (!id || !cleanName(label) || !knownColor || !knownAnimation) return null
  return {id, label: cleanName(label), color: knownColor, animation: knownAnimation}
}

/** Reads a game from untrusted data. Returns null when anything is wrong. */
export const parseGame = (value: unknown): Game | null => {
  if (!isRecord(value)) return null
  const {id, name, outcomes, noRepeat} = value
  if (typeof id !== 'string' || !id || typeof name !== 'string' || !Array.isArray(outcomes)) return null
  const parsed = outcomes.map(parseOutcome)
  if (parsed.some(o => o === null)) return null
  const game: Game = {id, name: cleanName(name), outcomes: parsed as Outcome[], noRepeat: noRepeat !== false}
  return findProblem(game) ? null : game
}
