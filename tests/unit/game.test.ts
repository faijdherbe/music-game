import {describe, expect, it} from 'vitest'
import {cleanName, createGame, createOutcome, findProblem, isClassic, MAX_NAME_LENGTH, MAX_OUTCOMES, parseGame} from '../../src/domain/game.ts'
import type {Game, Outcome} from '../../src/domain/types.ts'

const outcome = (label: string): Outcome => ({id: label, label, color: 'yellow', animation: 'plasma'})
const game = (overrides: Partial<Game> = {}): Game => ({id: 'g', name: 'Quiz', outcomes: [outcome('A'), outcome('B')], noRepeat: true, ...overrides})

describe('cleanName', () => {
  it('collapses whitespace and limits the length', () => {
    expect(cleanName('  Sam   Smith ')).toBe('Sam Smith')
    expect(cleanName('x'.repeat(100))).toHaveLength(MAX_NAME_LENGTH)
  })
})

describe('createOutcome', () => {
  it('uses colors and animations that are still free', () => {
    const outcomes: Outcome[] = []
    for (let i = 0; i < 8; i++) outcomes.push(createOutcome(outcomes))
    expect(new Set(outcomes.map(o => o.color)).size).toBe(8)
    expect(new Set(outcomes.map(o => o.animation)).size).toBe(8)
  })

  it('keeps working when everything is in use', () => {
    const outcomes: Outcome[] = []
    for (let i = 0; i < MAX_OUTCOMES; i++) outcomes.push(createOutcome(outcomes))
    expect(outcomes.every(o => o.color && o.animation)).toBe(true)
  })
})

describe('findProblem', () => {
  it('accepts a complete game', () => expect(findProblem(game())).toBeNull())
  it('needs a name', () => expect(findProblem(game({name: '  '}))).toBe('name'))
  it('needs at least one outcome', () => expect(findProblem(game({outcomes: []}))).toBe('outcomes'))
  it('limits the number of outcomes', () => expect(findProblem(game({outcomes: Array.from({length: MAX_OUTCOMES + 1}, (_, i) => outcome(`${i}`))}))).toBe('outcomes'))
  it('needs a label on every outcome', () => expect(findProblem(game({outcomes: [outcome('A'), outcome('')]}))).toBe('label'))
  it('only asks a new game for a name', () => expect(findProblem(createGame())).toBe('name'))
})

describe('isClassic', () => {
  it('is classic with exactly one outcome', () => {
    expect(isClassic([outcome('A')])).toBe(true)
    expect(isClassic([outcome('A'), outcome('B')])).toBe(false)
  })
})

describe('parseGame', () => {
  it('reads back what was stored', () => expect(parseGame(JSON.parse(JSON.stringify(game())))).toEqual(game()))

  it.each([
    ['null', null],
    ['a list', []],
    ['a missing id', {...game(), id: undefined}],
    ['an unknown color', game({outcomes: [{...outcome('A'), color: 'beige' as never}]})],
    ['an unknown animation', game({outcomes: [{...outcome('A'), animation: 'nope' as never}]})],
    ['an empty label', game({outcomes: [outcome(' ')]})]
  ])('refuses %s', (_, value) => expect(parseGame(value)).toBeNull())
})
